"""Video understanding endpoints (Qwen-VL)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from api.dependencies import get_db_session
from api.auth_dependencies import get_current_user
from db.models.user import User
from schemas.medeo import MedeoEnvelope
from schemas.vl import AnalyzeVideoRequest, VideoAiCacheResponse
from schemas.vl_social import GenerateSocialKitRequest
from services.qwen_vl_service import qwen_vl_service
from services.video_ai_cache_service import video_ai_cache_service
from services.vl_social_service import vl_social_service

router = APIRouter()


@router.post('/analyze-video', response_model=MedeoEnvelope)
async def analyze_video(
    payload: AnalyzeVideoRequest,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> MedeoEnvelope:
    """Analyze a video and extract voiceover script + analysis text."""

    _ = user  # reserved for future per-user quotas/logging
    resp = await qwen_vl_service.analyze_video(
        video_url=payload.video_url,
        fps=payload.fps,
    )
    await video_ai_cache_service.save_analysis(
        session=session,
        video_url=payload.video_url,
        analysis=resp,
    )
    return MedeoEnvelope(code=200, message='success', data=resp.model_dump())


@router.post('/social-kit', response_model=MedeoEnvelope)
async def generate_social_kit(
    payload: GenerateSocialKitRequest,
    model: str | None = Query(default=None),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> MedeoEnvelope:
    """Generate titles/caption/tags based on video analysis via Gemini."""

    _ = user  # reserved for future per-user quotas/logging
    used_model = model or 'gemini-3-pro-high'
    resp = await vl_social_service.generate(request=payload, model=used_model)
    if payload.video_url:
        await video_ai_cache_service.save_social_kit(
            session=session,
            video_url=payload.video_url,
            social_kit=resp,
        )
    return MedeoEnvelope(code=200, message='success', data=resp.model_dump())


@router.get('/cache', response_model=MedeoEnvelope)
async def get_video_cache(
    video_url: str = Query(min_length=1),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> MedeoEnvelope:
    """Fetch cached analysis/social kit for a video."""

    _ = user  # reserved for future per-user scopes
    cached = await video_ai_cache_service.get_cache(
        session=session,
        video_url=video_url,
    )
    if not cached:
        return MedeoEnvelope(code=200, message='success', data=None)
    data = VideoAiCacheResponse(
        video_url=cached.video_url,
        analysis=cached.analysis,
        social_kit=cached.social_kit,
        audit_task_id=cached.audit_task_id,
        audit_status=cached.audit_status,
    )
    return MedeoEnvelope(code=200, message='success', data=data.model_dump())

