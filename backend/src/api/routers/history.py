"""History endpoints (downloads)."""

from __future__ import annotations

from datetime import timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth_dependencies import get_current_user, get_current_user_readonly
from api.dependencies import get_db_session, get_db_session_readonly
from db.models.user import User
from schemas.templated import (
    CreateVideoHistoryRequest,
    CreateVideoHistoryResponse,
    CreateVideoDraftRequest,
    ImageHistoryItem,
    ImageHistoryListResponse,
    TemplatedEnvelope,
    UpdateVideoDraftRequest,
    VideoDraftItem,
    VideoDraftListResponse,
    VideoHistoryItem,
    VideoHistoryListResponse,
)
from services.templated_download_service import templated_download_service
from services.video_draft_service import video_draft_service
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
        skip_transfer=payload.skip_transfer,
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


@router.post('/drafts', response_model=TemplatedEnvelope)
async def create_video_draft(
    payload: CreateVideoDraftRequest,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> TemplatedEnvelope:
    """Create a video draft record."""

    row = None
    if payload.draft_key:
        row = await video_draft_service.get_by_key(
            session=session, user_id=int(user.id), draft_key=payload.draft_key
        )
    if row:
        row = await video_draft_service.update_draft(
            session=session,
            record_id=int(row.id),
            user_id=int(user.id),
            draft_key=payload.draft_key,
            topic_title=payload.topic_title,
            topic_tags=payload.topic_tags,
            template_id=payload.template_id,
            template_name=payload.template_name,
            thumbnail_url=payload.thumbnail_url,
            script=payload.script,
            aspect_ratio=payload.aspect_ratio,
            duration_seconds=payload.duration_seconds,
            asset_sources=payload.asset_sources,
            reference_urls=payload.reference_urls,
        )
    else:
        row = await video_draft_service.create_draft(
            session=session,
            user_id=int(user.id),
            draft_key=payload.draft_key,
            topic_title=payload.topic_title,
            topic_tags=payload.topic_tags,
            template_id=payload.template_id,
            template_name=payload.template_name,
            thumbnail_url=payload.thumbnail_url,
            script=payload.script,
            aspect_ratio=payload.aspect_ratio,
            duration_seconds=payload.duration_seconds,
            asset_sources=payload.asset_sources,
            reference_urls=payload.reference_urls,
        )
    row = await video_draft_service.get_by_id(
        session=session, record_id=int(row.id), user_id=int(user.id)
    )
    item = VideoDraftItem(
        id=int(row.id),
        draft_key=row.draft_key,
        topic_title=row.topic_title,
        topic_tags=video_draft_service.to_topic_tags(row),
        template_id=row.template_id,
        template_name=row.template_name,
        thumbnail_url=row.thumbnail_url,
        script=row.script,
        aspect_ratio=row.aspect_ratio,
        duration_seconds=row.duration_seconds,
        asset_sources=video_draft_service.to_asset_sources(row),
        reference_urls=video_draft_service.to_reference_urls(row),
        created_at=row.created_at.astimezone(timezone.utc).isoformat(),
        updated_at=row.updated_at.astimezone(timezone.utc).isoformat(),
    )
    return TemplatedEnvelope(code=200, message='success', data=item.model_dump())


@router.put('/drafts/{record_id}', response_model=TemplatedEnvelope)
async def update_video_draft(
    record_id: int,
    payload: UpdateVideoDraftRequest,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> TemplatedEnvelope:
    """Update a draft record."""

    row = await video_draft_service.update_draft(
        session=session,
        record_id=record_id,
        user_id=int(user.id),
        draft_key=payload.draft_key,
        topic_title=payload.topic_title,
        topic_tags=payload.topic_tags,
        template_id=payload.template_id,
        template_name=payload.template_name,
        thumbnail_url=payload.thumbnail_url,
        script=payload.script,
        aspect_ratio=payload.aspect_ratio,
        duration_seconds=payload.duration_seconds,
        asset_sources=payload.asset_sources,
        reference_urls=payload.reference_urls,
    )
    row = await video_draft_service.get_by_id(
        session=session, record_id=int(row.id), user_id=int(user.id)
    )
    item = VideoDraftItem(
        id=int(row.id),
        draft_key=row.draft_key,
        topic_title=row.topic_title,
        topic_tags=video_draft_service.to_topic_tags(row),
        template_id=row.template_id,
        template_name=row.template_name,
        thumbnail_url=row.thumbnail_url,
        script=row.script,
        aspect_ratio=row.aspect_ratio,
        duration_seconds=row.duration_seconds,
        asset_sources=video_draft_service.to_asset_sources(row),
        reference_urls=video_draft_service.to_reference_urls(row),
        created_at=row.created_at.astimezone(timezone.utc).isoformat(),
        updated_at=row.updated_at.astimezone(timezone.utc).isoformat(),
    )
    return TemplatedEnvelope(code=200, message='success', data=item.model_dump())


@router.get('/drafts', response_model=TemplatedEnvelope)
async def list_video_drafts(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: User = Depends(get_current_user_readonly),
    session: AsyncSession = Depends(get_db_session_readonly),
) -> TemplatedEnvelope:
    """List video drafts for current user."""

    rows = await video_draft_service.list_user_drafts(
        session=session,
        user_id=int(user.id),
        limit=limit,
        offset=offset,
    )
    items = [
        VideoDraftItem(
            id=int(r.id),
            draft_key=r.draft_key,
            topic_title=r.topic_title,
            topic_tags=video_draft_service.to_topic_tags(r),
            template_id=r.template_id,
            template_name=r.template_name,
            thumbnail_url=r.thumbnail_url,
            script=r.script,
            aspect_ratio=r.aspect_ratio,
            duration_seconds=r.duration_seconds,
            asset_sources=video_draft_service.to_asset_sources(r),
            reference_urls=video_draft_service.to_reference_urls(r),
            created_at=r.created_at.astimezone(timezone.utc).isoformat(),
            updated_at=r.updated_at.astimezone(timezone.utc).isoformat(),
        )
        for r in rows
    ]
    return TemplatedEnvelope(
        code=200,
        message='success',
        data=VideoDraftListResponse(items=items).model_dump(),
    )

