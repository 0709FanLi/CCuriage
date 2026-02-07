"""Video audit endpoints (Volcengine veImageX)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth_dependencies import get_current_user
from api.dependencies import get_db_session
from db.models.user import User
from schemas.medeo import MedeoEnvelope
from schemas.volc_audit import (
    CreateVideoAuditTaskRequest,
    CreateVideoAuditTaskResponse,
    VideoAuditStatusResponse,
)
from services.video_ai_cache_service import video_ai_cache_service
from services.volc_audit_service import volc_audit_service

router = APIRouter()


@router.post('/videos', response_model=MedeoEnvelope)
async def create_video_audit_task(
    payload: CreateVideoAuditTaskRequest,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> MedeoEnvelope:
    """Create a volc veImageX video audit task."""

    _ = user
    task_id = await volc_audit_service.create_video_audit_task(video_url=payload.video_url)
    await video_ai_cache_service.save_audit_task(
        session=session,
        video_url=payload.video_url,
        task_id=task_id,
    )
    return MedeoEnvelope(
        code=200,
        message='success',
        data=CreateVideoAuditTaskResponse(task_id=task_id).model_dump(),
    )


@router.get('/videos/{task_id}', response_model=MedeoEnvelope)
async def get_video_audit_status(
    task_id: str,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> MedeoEnvelope:
    """Get audit status from backend store (updated by callback)."""

    _ = user
    resp: VideoAuditStatusResponse = volc_audit_service.get_status(task_id=task_id)
    rec = volc_audit_service.get_record(task_id=task_id)
    if rec and rec.video_url:
        await video_ai_cache_service.save_audit_status(
            session=session,
            video_url=rec.video_url,
            task_id=task_id,
            status=resp,
        )
    return MedeoEnvelope(code=200, message='success', data=resp.model_dump())

