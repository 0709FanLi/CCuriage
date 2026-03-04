"""Medeo proxy endpoints."""

from __future__ import annotations

import asyncio
import logging
from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth_dependencies import get_current_user
from api.dependencies import get_db_session
from config.settings import get_settings
from db.models.user import User
from schemas.medeo import (
    MedeoCreateFromUrlRequest,
    MedeoEnvelope,
    MedeoInitiateRequest,
    MedeoInitiateResponse,
    MedeoLastTaskStatus,
    MedeoMediaJob,
    MedeoRecipeList,
    MedeoRenderJobRequest,
    MedeoRenderJobResponse,
    MedeoResolveMediaIdsRequest,
    MedeoResolveMediaIdsResponse,
)
from services.medeo_service import MedeoServiceError, medeo_service

router = APIRouter()
logger = logging.getLogger(__name__)


def _join_oss(base: str, key: str | None) -> str | None:
    if not key:
        return None
    b = base.rstrip('/') + '/'
    return b + key.lstrip('/')


@router.get('/recipes', response_model=MedeoEnvelope)
async def list_recipes(
    limit: int = Query(default=20, ge=1, le=100),
    order: str = Query(default='desc', pattern='^(asc|desc)$'),
    ending_before: str | None = Query(default=None),
    cursor: str | None = Query(default=None),
) -> MedeoEnvelope:
    """Proxy Medeo recipes list.

    Returns:
        MedeoEnvelope: {code,message,data:{has_more,next_cursor,list:[...]}}
    """

    settings = get_settings()
    page_cursor = ending_before or cursor
    try:
        raw = await medeo_service.list_recipes(
            limit=limit, order=order, ending_before=page_cursor
        )
    except MedeoServiceError as exc:
        logger.exception('Medeo recipes failed')
        return MedeoEnvelope(
            code=200,
            message='success',
            data=MedeoRecipeList().model_dump(by_alias=True),
        )

    # Normalize keys and add thumb_url/video_url
    data: dict[str, Any] = {
        'has_more': bool(raw.get('has_more', False)),
        'next_cursor': raw.get('next_cursor'),
        'list': [],
    }
    items = raw.get('list') or []
    if isinstance(items, list):
        for item in items:
            if not isinstance(item, dict):
                continue
            thumb_key = item.get('thumb_storage_key')
            video_key = item.get('video_storage_key')
            highlight_key = item.get('highlight_video_storage_key')
            normalized = {**item}
            normalized['thumb_url'] = _join_oss(settings.medeo_oss_base_url, thumb_key)
            normalized['video_url'] = _join_oss(settings.medeo_oss_base_url, video_key)
            normalized['highlight_video_url'] = _join_oss(
                settings.medeo_oss_base_url, highlight_key
            )
            data['list'].append(normalized)

    return MedeoEnvelope(code=200, message='success', data=data)


@router.post('/medias:create_from_url', response_model=MedeoEnvelope)
async def medias_create_from_url(
    payload: MedeoCreateFromUrlRequest,
    _user: User = Depends(get_current_user),
) -> MedeoEnvelope:
    """Create Medeo media from a public URL."""

    raw = await medeo_service.create_media_from_url(url=payload.url)
    job = MedeoMediaJob(
        id=str(raw.get('id')),
        state=str(raw.get('state')),
        media_ids=raw.get('media_ids'),
    )
    return MedeoEnvelope(code=200, message='success', data=job.model_dump())


@router.get('/medias:create_medias_job', response_model=MedeoEnvelope)
async def medias_create_medias_job(
    job_id: str,
    _user: User = Depends(get_current_user),
) -> MedeoEnvelope:
    """Poll Medeo media creation job."""

    raw = await medeo_service.get_create_medias_job(job_id=job_id)
    job = MedeoMediaJob(
        id=str(raw.get('id')),
        state=str(raw.get('state')),
        media_ids=raw.get('media_ids'),
    )
    return MedeoEnvelope(code=200, message='success', data=job.model_dump())


@router.post('/medias:resolve', response_model=MedeoEnvelope)
async def medias_resolve(
    payload: MedeoResolveMediaIdsRequest,
    _user: User = Depends(get_current_user),
) -> MedeoEnvelope:
    """Resolve reference URLs into Medeo media_ids (with polling)."""

    media_ids = await _resolve_media_ids(payload.reference_urls)
    data = MedeoResolveMediaIdsResponse(media_ids=media_ids)
    return MedeoEnvelope(code=200, message='success', data=data.model_dump())


def _map_asset_sources(mode: str, *, has_uploaded_assets: bool) -> list[str]:
    if mode == 'ai_video':
        sources = ['ai_videos']
    elif mode == 'ai_image':
        sources = ['ai_images']
    elif mode == 'my_uploaded_assets':
        sources = ['my_uploaded_assets']
    elif mode == 'stock_videos':
        sources = ['stock_videos']
    else:
        # auto
        sources = []
    if has_uploaded_assets and 'my_uploaded_assets' not in sources:
        sources = sources + ['my_uploaded_assets'] if sources else ['my_uploaded_assets']
    return sources


async def _resolve_media_ids(reference_urls: list[str]) -> list[str]:
    media_ids: list[str] = []
    for url in reference_urls:
        raw = await medeo_service.create_media_from_url(url=url)
        job_id = str(raw.get('id'))
        if not job_id:
            continue
        # Poll up to 120s (every 2s)
        for _ in range(60):
            job = await medeo_service.get_create_medias_job(job_id=job_id)
            state = str(job.get('state'))
            mids = job.get('media_ids') or []
            if state == 'completed' and isinstance(mids, list) and any(mids):
                media_ids.extend([str(x) for x in mids if x])
                break
            if state == 'failed':
                break
            await asyncio.sleep(2)
    # dedupe
    seen: set[str] = set()
    out: list[str] = []
    for mid in media_ids:
        if mid in seen:
            continue
        seen.add(mid)
        out.append(mid)
    return out


@router.post('/projects/initiate', response_model=MedeoEnvelope)
async def initiate_project(
    payload: MedeoInitiateRequest,
    _user: User = Depends(get_current_user),
) -> MedeoEnvelope:
    """Initiate a Medeo video creation."""

    settings = get_settings()
    resolved_media_ids = list(payload.media_ids)
    if payload.reference_urls:
        resolved_media_ids.extend(await _resolve_media_ids(payload.reference_urls))
    resolved_media_ids = [m for m in resolved_media_ids if m]

    asset_sources = payload.settings.asset_sources
    if not asset_sources:
        # allow frontend to send a mode value via "asset_sources" as a single item
        asset_sources = []
    # We support a convention: if frontend passes no asset_sources, backend defaults to auto.
    # Ensure uploaded assets are included when media_ids exists.
    has_uploaded = bool(resolved_media_ids)
    if not asset_sources:
        asset_sources = _map_asset_sources('auto', has_uploaded_assets=has_uploaded)
    else:
        if has_uploaded and 'my_uploaded_assets' not in asset_sources:
            asset_sources = asset_sources + ['my_uploaded_assets']

    initiate_payload: dict[str, Any] = {
        'media_ids': resolved_media_ids,
        'message': {
            'sender_id': 'ccuriage',
            'content': [{'text': {'type': 'text', 'text': payload.prompt}}],
        },
        'settings': {
            'duration_ms': payload.settings.duration_ms,
            'aspect_ratio': payload.settings.aspect_ratio,
            'asset_sources': asset_sources,
            'recipe_id': payload.settings.recipe_id,
        },
    }
    if payload.settings.voice_id:
        initiate_payload['settings']['voice_id'] = payload.settings.voice_id
    if payload.settings.video_style_id:
        initiate_payload['settings']['video_style_id'] = payload.settings.video_style_id

    raw = await medeo_service.initiate_video_creation(initiate_payload)
    resp = MedeoInitiateResponse(
        project_id=raw.get('project_id'),
        video_draft_id=raw.get('video_draft_id'),
        chat_session_id=str(raw.get('chat_session_id')),
    )
    return MedeoEnvelope(code=200, message='success', data=resp.model_dump())


@router.get('/chat-sessions/{chat_session_id}/last-task-status', response_model=MedeoEnvelope)
async def chat_last_task_status(
    chat_session_id: str,
    _user: User = Depends(get_current_user),
) -> MedeoEnvelope:
    """Poll task status for a chat session."""

    raw = await medeo_service.get_last_task_status(chat_session_id=chat_session_id)
    debug: dict[str, Any] | None = None
    if str(raw.get('status')) == 'completed' and not raw.get('video_draft_op_record_id'):
        try:
            cs = await medeo_service.get_chat_session(chat_session_id=chat_session_id)
            todo_list = cs.get('todo_list') if isinstance(cs, dict) else None
            script = cs.get('script') if isinstance(cs, dict) else None
            script_content = (
                (script.get('content') if isinstance(script, dict) else None) if script else None
            )
            debug = {
                'todo_list_count': len(todo_list) if isinstance(todo_list, list) else None,
                'script_content_length': len(script_content)
                if isinstance(script_content, str)
                else None,
                'last_applied_notif_id': cs.get('last_applied_notif_id') if isinstance(cs, dict) else None,
            }
        except Exception:
            logger.exception('Failed to fetch Medeo chat session debug')
    data = MedeoLastTaskStatus(
        status=str(raw.get('status')),
        video_draft_op_record_id=raw.get('video_draft_op_record_id'),
        debug=debug,
    )
    return MedeoEnvelope(code=200, message='success', data=data.model_dump())


@router.post('/render-video-jobs', response_model=MedeoEnvelope)
async def create_render_video_job(
    payload: MedeoRenderJobRequest,
    _user: User = Depends(get_current_user),
) -> MedeoEnvelope:
    """Create a render job."""

    raw = await medeo_service.create_render_job(
        video_draft_op_record_id=payload.video_draft_op_record_id
    )
    data = MedeoRenderJobResponse(
        video_draft_op_record_id=raw.get('video_draft_op_record_id'),
        status=raw.get('status'),
        result=raw.get('result'),
    )
    return MedeoEnvelope(code=200, message='success', data=data.model_dump())


@router.get('/render-video-jobs', response_model=MedeoEnvelope)
async def get_render_video_job(
    video_draft_op_record_id: str,
    _user: User = Depends(get_current_user),
) -> MedeoEnvelope:
    """Query render job status and return full_url when possible."""

    settings = get_settings()
    raw = await medeo_service.get_render_job(video_draft_op_record_id=video_draft_op_record_id)
    result = raw.get('result') or None
    if isinstance(result, dict):
        url = result.get('url')
        if isinstance(url, str) and url and not url.startswith('http'):
            result['full_url'] = f'{settings.medeo_oss_base_url.rstrip("/")}/{url.lstrip("/")}'
        elif isinstance(url, str) and url.startswith('http'):
            result.setdefault('full_url', url)
    data = MedeoRenderJobResponse(
        video_draft_op_record_id=raw.get('video_draft_op_record_id'),
        status=raw.get('status'),
        result=result,
    )
    return MedeoEnvelope(code=200, message='success', data=data.model_dump())

