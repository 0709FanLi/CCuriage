"""Templated download repository."""

from __future__ import annotations

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models.templated_download import TemplatedDownload


class TemplatedDownloadRepository:
    """DB access layer for TemplatedDownload."""

    async def create(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        template_id: str | None,
        template_name: str | None,
        thumbnail_url: str | None,
        render_id: str | None,
        render_url: str | None,
        oss_object_key: str,
        oss_url: str,
    ) -> TemplatedDownload:
        """Create a new record."""

        row = TemplatedDownload(
            user_id=user_id,
            template_id=template_id,
            template_name=template_name,
            thumbnail_url=thumbnail_url,
            render_id=render_id,
            render_url=render_url,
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
    ) -> list[TemplatedDownload]:
        """List image downloads by user."""

        result = await session.execute(
            select(TemplatedDownload)
            .where(TemplatedDownload.user_id == user_id)
            .order_by(desc(TemplatedDownload.created_at), desc(TemplatedDownload.id))
            .limit(limit)
            .offset(offset)
        )
        return list(result.scalars().all())

    async def get_by_id_and_user(
        self, *, session: AsyncSession, record_id: int, user_id: int
    ) -> TemplatedDownload | None:
        """Get a single record by id and user_id."""

        result = await session.execute(
            select(TemplatedDownload).where(
                TemplatedDownload.id == record_id,
                TemplatedDownload.user_id == user_id,
            )
        )
        return result.scalar_one_or_none()

