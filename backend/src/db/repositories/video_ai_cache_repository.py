"""Video AI cache repository."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError

from db.models.video_ai_cache import VideoAiCache


class VideoAiCacheRepository:
    """DB access layer for VideoAiCache."""

    async def get_by_url(self, *, session: AsyncSession, video_url: str) -> VideoAiCache | None:
        result = await session.execute(
            select(VideoAiCache).where(VideoAiCache.video_url == video_url)
        )
        return result.scalar_one_or_none()

    async def upsert(
        self,
        *,
        session: AsyncSession,
        video_url: str,
        analysis_json: str | None = None,
        social_kit_json: str | None = None,
        audit_task_id: str | None = None,
        audit_status_json: str | None = None,
    ) -> VideoAiCache:
        row = await self.get_by_url(session=session, video_url=video_url)
        if row:
            if analysis_json is not None:
                row.analysis_json = analysis_json
            if social_kit_json is not None:
                row.social_kit_json = social_kit_json
            if audit_task_id is not None:
                row.audit_task_id = audit_task_id
            if audit_status_json is not None:
                row.audit_status_json = audit_status_json
            await session.flush()
            return row
        try:
            row = VideoAiCache(
                video_url=video_url,
                analysis_json=analysis_json,
                social_kit_json=social_kit_json,
                audit_task_id=audit_task_id,
                audit_status_json=audit_status_json,
            )
            session.add(row)
            await session.flush()
            return row
        except IntegrityError:
            await session.rollback()
            row = await self.get_by_url(session=session, video_url=video_url)
            if not row:
                raise
            if analysis_json is not None:
                row.analysis_json = analysis_json
            if social_kit_json is not None:
                row.social_kit_json = social_kit_json
            if audit_task_id is not None:
                row.audit_task_id = audit_task_id
            if audit_status_json is not None:
                row.audit_status_json = audit_status_json
            await session.flush()
            return row
