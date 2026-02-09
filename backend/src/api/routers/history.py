"""History endpoints (downloads)."""

from __future__ import annotations

from datetime import timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth_dependencies import get_current_user
from api.dependencies import get_db_session
from db.models.user import User
from schemas.templated import (
    CreateVideoHistoryRequest,
    CreateVideoHistoryResponse,
    ImageHistoryItem,
    ImageHistoryListResponse,
    TemplatedEnvelope,
    VideoHistoryItem,
    VideoHistoryListResponse,
)
from services.templated_download_service import templated_download_service
from services.video_download_service import video_download_service

router = APIRouter()


@router.get('/images', response_model=TemplatedEnvelope)
async def list_image_history(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> TemplatedEnvelope:
    """List image creation history for current user."""

    rows = await templated_download_service.list_user_images(
        session=session,
        user_id=int(user.id),
        limit=limit,
        offset=offset,
    )
    items = [
        ImageHistoryItem(
            id=int(r.id),
            template_id=r.template_id,
            template_name=r.template_name,
            thumbnail_url=r.thumbnail_url,
            oss_url=r.oss_url,
            created_at=r.created_at.astimezone(timezone.utc).isoformat(),
        )
        for r in rows
    ]
    return TemplatedEnvelope(
        code=200,
        message='success',
        data=ImageHistoryListResponse(items=items).model_dump(),
    )


@router.get('/images/{record_id}', response_model=TemplatedEnvelope)
async def get_image_history_detail(
    record_id: int,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> TemplatedEnvelope:
    """Get an image history record detail."""

    r = await templated_download_service.get_user_image(
        session=session, user_id=int(user.id), record_id=record_id
    )
    item = ImageHistoryItem(
        id=int(r.id),
        template_id=r.template_id,
        template_name=r.template_name,
        thumbnail_url=r.thumbnail_url,
        oss_url=r.oss_url,
        created_at=r.created_at.astimezone(timezone.utc).isoformat(),
    )
    return TemplatedEnvelope(code=200, message='success', data=item.model_dump())


@router.post('/videos', response_model=TemplatedEnvelope)
async def create_video_history(
    payload: CreateVideoHistoryRequest,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> TemplatedEnvelope:
    """Transfer generated video to OSS and persist history record."""

    record_id = await video_download_service.persist_from_source_url(
        session=session,
        user_id=int(user.id),
        topic_title=payload.topic_title,
        template_id=payload.template_id,
        template_name=payload.template_name,
        thumbnail_url=payload.thumbnail_url,
        script=payload.script,
        source_url=payload.video_url,
    )
    row = await video_download_service.get_user_video(
        session=session, user_id=int(user.id), record_id=record_id
    )
    resp = CreateVideoHistoryResponse(id=int(row.id), oss_url=row.oss_url)
    return TemplatedEnvelope(code=200, message='success', data=resp.model_dump())


@router.get('/videos', response_model=TemplatedEnvelope)
async def list_video_history(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> TemplatedEnvelope:
    """List video creation history for current user."""

    rows = await video_download_service.list_user_videos(
        session=session,
        user_id=int(user.id),
        limit=limit,
        offset=offset,
    )
    items = [
        VideoHistoryItem(
            id=int(r.id),
            topic_title=r.topic_title,
            template_id=r.template_id,
            template_name=r.template_name,
            thumbnail_url=r.thumbnail_url,
            script=r.script,
            source_url=r.source_url,
            oss_url=r.oss_url,
            created_at=r.created_at.astimezone(timezone.utc).isoformat(),
        )
        for r in rows
    ]
    return TemplatedEnvelope(
        code=200,
        message='success',
        data=VideoHistoryListResponse(items=items).model_dump(),
    )


@router.get('/videos/{record_id}', response_model=TemplatedEnvelope)
async def get_video_history_detail(
    record_id: int,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> TemplatedEnvelope:
    """Get a video history record detail."""

    r = await video_download_service.get_user_video(
        session=session, user_id=int(user.id), record_id=record_id
    )
    item = VideoHistoryItem(
        id=int(r.id),
        topic_title=r.topic_title,
        template_id=r.template_id,
        template_name=r.template_name,
        thumbnail_url=r.thumbnail_url,
        script=r.script,
        source_url=r.source_url,
        oss_url=r.oss_url,
        created_at=r.created_at.astimezone(timezone.utc).isoformat(),
    )
    return TemplatedEnvelope(code=200, message='success', data=item.model_dump())

