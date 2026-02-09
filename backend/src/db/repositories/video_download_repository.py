"""Video download repository."""

from __future__ import annotations

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models.video_download import VideoDownload


class VideoDownloadRepository:
    """DB access layer for VideoDownload."""

    async def get_by_source_url(
        self, *, session: AsyncSession, user_id: int, source_url: str
    ) -> VideoDownload | None:
        """Get latest record by user_id and source_url."""

        result = await session.execute(
            select(VideoDownload)
            .where(VideoDownload.user_id == user_id, VideoDownload.source_url == source_url)
            .order_by(desc(VideoDownload.id))
            .limit(1)
        )
        return result.scalar_one_or_none()

    async def create(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        topic_title: str | None,
        template_id: str | None,
        template_name: str | None,
        thumbnail_url: str | None,
        script: str | None,
        source_url: str,
        oss_object_key: str,
        oss_url: str,
    ) -> VideoDownload:
        """Create a new record."""

        row = VideoDownload(
            user_id=user_id,
            topic_title=topic_title,
            template_id=template_id,
            template_name=template_name,
            thumbnail_url=thumbnail_url,
            script=script,
            source_url=source_url,
            oss_object_key=oss_object_key,
            oss_url=oss_url,
        )
        session.add(row)
        await session.flush()
        return row

    async def list_by_user(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        limit: int = 50,
        offset: int = 0,
    ) -> list[VideoDownload]:
        """List video downloads by user."""

        result = await session.execute(
            select(VideoDownload)
            .where(VideoDownload.user_id == user_id)
            .order_by(desc(VideoDownload.created_at), desc(VideoDownload.id))
            .limit(limit)
            .offset(offset)
        )
        return list(result.scalars().all())

    async def get_by_id_and_user(
        self, *, session: AsyncSession, record_id: int, user_id: int
    ) -> VideoDownload | None:
        """Get a single record by id and user_id."""

        result = await session.execute(
            select(VideoDownload).where(
                VideoDownload.id == record_id,
                VideoDownload.user_id == user_id,
            )
        )
        return result.scalar_one_or_none()

