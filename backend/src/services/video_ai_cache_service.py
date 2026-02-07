"""Video AI cache service."""

from __future__ import annotations

import json
from dataclasses import dataclass

from sqlalchemy.ext.asyncio import AsyncSession

from db.repositories.video_ai_cache_repository import VideoAiCacheRepository
from schemas.vl import AnalyzeVideoResponse
from schemas.vl_social import GenerateSocialKitResponse
from schemas.volc_audit import VideoAuditStatusResponse


@dataclass
class VideoAiCachePayload:
    """Parsed cache payload."""

    video_url: str
    analysis: AnalyzeVideoResponse | None
    social_kit: GenerateSocialKitResponse | None
    audit_task_id: str | None
    audit_status: VideoAuditStatusResponse | None


class VideoAiCacheService:
    """Store/retrieve AI cache for videos."""

    def __init__(self) -> None:
        self._repo = VideoAiCacheRepository()

    async def get_cache(
        self,
        *,
        session: AsyncSession,
        video_url: str,
    ) -> VideoAiCachePayload | None:
        row = await self._repo.get_by_url(session=session, video_url=video_url)
        if not row:
            return None
        analysis = self._safe_load_analysis(row.analysis_json)
        social_kit = self._safe_load_social_kit(row.social_kit_json)
        audit_status = self._safe_load_audit_status(row.audit_status_json)
        return VideoAiCachePayload(
            video_url=row.video_url,
            analysis=analysis,
            social_kit=social_kit,
            audit_task_id=row.audit_task_id,
            audit_status=audit_status,
        )

    async def save_analysis(
        self,
        *,
        session: AsyncSession,
        video_url: str,
        analysis: AnalyzeVideoResponse,
    ) -> None:
        payload = json.dumps(analysis.model_dump(), ensure_ascii=False)
        await self._repo.upsert(
            session=session,
            video_url=video_url,
            analysis_json=payload,
        )

    async def save_social_kit(
        self,
        *,
        session: AsyncSession,
        video_url: str,
        social_kit: GenerateSocialKitResponse,
    ) -> None:
        payload = json.dumps(social_kit.model_dump(), ensure_ascii=False)
        await self._repo.upsert(
            session=session,
            video_url=video_url,
            social_kit_json=payload,
        )

    async def save_audit_task(
        self,
        *,
        session: AsyncSession,
        video_url: str,
        task_id: str,
    ) -> None:
        await self._repo.upsert(
            session=session,
            video_url=video_url,
            audit_task_id=task_id,
        )

    async def save_audit_status(
        self,
        *,
        session: AsyncSession,
        video_url: str,
        task_id: str,
        status: VideoAuditStatusResponse,
    ) -> None:
        payload = json.dumps(status.model_dump(), ensure_ascii=False)
        await self._repo.upsert(
            session=session,
            video_url=video_url,
            audit_task_id=task_id,
            audit_status_json=payload,
        )

    def _safe_load_analysis(self, raw: str | None) -> AnalyzeVideoResponse | None:
        if not raw:
            return None
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            return None
        try:
            return AnalyzeVideoResponse.model_validate(data)
        except ValueError:
            return None

    def _safe_load_social_kit(
        self,
        raw: str | None,
    ) -> GenerateSocialKitResponse | None:
        if not raw:
            return None
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            return None
        try:
            return GenerateSocialKitResponse.model_validate(data)
        except ValueError:
            return None

    def _safe_load_audit_status(self, raw: str | None) -> VideoAuditStatusResponse | None:
        if not raw:
            return None
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            return None
        try:
            return VideoAuditStatusResponse.model_validate(data)
        except ValueError:
            return None


video_ai_cache_service = VideoAiCacheService()
