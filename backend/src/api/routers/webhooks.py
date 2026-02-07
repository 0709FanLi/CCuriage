"""Webhook endpoints."""

from __future__ import annotations

import asyncio
import base64
import json
import logging
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.dependencies import get_db_session
from db.session import get_sessionmaker
from schemas.templated import TemplatedDownloadEvent, TemplatedEnvelope
from services.templated_download_service import templated_download_service
from services.video_ai_cache_service import video_ai_cache_service
from services.volc_audit_service import volc_audit_service

router = APIRouter()
logger = logging.getLogger(__name__)


def _try_parse_metadata(value: Any) -> dict[str, Any] | None:
    if value is None:
        return None
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        # Some setups may pass metadata as base64 json string.
        try:
            decoded = base64.urlsafe_b64decode(value + '===').decode('utf-8')
            obj = json.loads(decoded)
            return obj if isinstance(obj, dict) else None
        except Exception:
            return None
    return None


async def _handle_templated_download(payload: TemplatedDownloadEvent) -> None:
    metadata = _try_parse_metadata(payload.metadata)
    user_id_raw = (metadata or {}).get('userId')
    try:
        user_id = int(user_id_raw)
    except Exception:
        logger.warning(
            'Templated webhook ignored: missing userId (template_id=%s render_id=%s)',
            payload.template_id,
            payload.render_id,
        )
        return

    render_url = payload.render_url
    if not render_url:
        logger.warning(
            'Templated webhook ignored: missing renderUrl (user_id=%s template_id=%s)',
            user_id,
            payload.template_id,
        )
        return

    logger.info(
        'Templated download received: user_id=%s template_id=%s render_id=%s',
        user_id,
        payload.template_id,
        payload.render_id,
    )

    sessionmaker = get_sessionmaker()
    async with sessionmaker() as session:
        try:
            record_id = await templated_download_service.persist_from_webhook(
                session=session,
                user_id=user_id,
                template_id=payload.template_id,
                template_name=(metadata or {}).get('templateName'),
                thumbnail_url=(metadata or {}).get('thumbnailUrl'),
                render_id=payload.render_id,
                render_url=render_url,
                metadata=metadata,
            )
            logger.info(
                'Templated download persisted: record_id=%s user_id=%s',
                record_id,
                user_id,
            )
        except Exception:
            await session.rollback()
            logger.exception('Failed to process templated webhook')


@router.post('/templated', response_model=TemplatedEnvelope)
async def templated_webhook(payload: dict[str, Any]) -> TemplatedEnvelope:
    """Receive Templated webhook events.

    For `action=download`, we asynchronously transfer `renderUrl` to OSS and
    persist a history record.
    """

    try:
        event = TemplatedDownloadEvent.model_validate(payload)
        meta_kind = type(event.metadata).__name__
        logger.info(
            'Webhook /templated: action=%s template_id=%s render_id=%s meta=%s',
            event.action,
            event.template_id,
            event.render_id,
            meta_kind,
        )
        if event.action == 'download' and event.render_url:
            asyncio.create_task(_handle_templated_download(event))
    except Exception:
        logger.exception('Templated webhook parse/schedule failed')

    return TemplatedEnvelope(code=200, message='success', data={'ok': True})


@router.post('/volc/video-audit', response_model=TemplatedEnvelope)
async def volc_video_audit_webhook(
    payload: dict[str, Any],
    session: AsyncSession = Depends(get_db_session),
) -> TemplatedEnvelope:
    """Receive veImageX video audit callback."""

    try:
        volc_audit_service.update_from_callback(payload=payload)
        task_id = str(payload.get('TaskId') or '').strip()
        if task_id:
            rec = volc_audit_service.get_record(task_id=task_id)
            if rec and rec.video_url:
                st = volc_audit_service.get_status(task_id=task_id)
                await video_ai_cache_service.save_audit_status(
                    session=session,
                    video_url=rec.video_url,
                    task_id=task_id,
                    status=st,
                )
    except Exception:
        logger.exception('Volc video audit webhook failed')
    return TemplatedEnvelope(code=200, message='success', data={'ok': True})

