"""Video draft repository."""

from __future__ import annotations

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models.video_draft import VideoDraft


class VideoDraftRepository:
    """DB access layer for VideoDraft."""

    async def create(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        draft_key: str | None,
        topic_title: str | None,
        topic_tags_json: str | None,
        template_id: str | None,
        template_name: str | None,
        thumbnail_url: str | None,
        script: str | None,
        aspect_ratio: str | None,
        duration_seconds: int | None,
        asset_sources_json: str | None,
        reference_urls_json: str | None,
    ) -> VideoDraft:
        """Create a new draft record."""

        row = VideoDraft(
            user_id=user_id,
            draft_key=draft_key,
            topic_title=topic_title,
            topic_tags_json=topic_tags_json,
            template_id=template_id,
            template_name=template_name,
            thumbnail_url=thumbnail_url,
            script=script,
            aspect_ratio=aspect_ratio,
            duration_seconds=duration_seconds,
            asset_sources_json=asset_sources_json,
            reference_urls_json=reference_urls_json,
        )
        session.add(row)
        await session.flush()
        return row

    async def update(
        self,
        *,
        session: AsyncSession,
        draft: VideoDraft,
        draft_key: str | None,
        topic_title: str | None,
        topic_tags_json: str | None,
        template_id: str | None,
        template_name: str | None,
        thumbnail_url: str | None,
        script: str | None,
        aspect_ratio: str | None,
        duration_seconds: int | None,
        asset_sources_json: str | None,
        reference_urls_json: str | None,
    ) -> VideoDraft:
        """Update an existing draft."""

        if draft_key is not None:
            draft.draft_key = draft_key
        draft.topic_title = topic_title
        draft.topic_tags_json = topic_tags_json
        draft.template_id = template_id
        draft.template_name = template_name
        draft.thumbnail_url = thumbnail_url
        draft.script = script
        draft.aspect_ratio = aspect_ratio
        draft.duration_seconds = duration_seconds
        draft.asset_sources_json = asset_sources_json
        draft.reference_urls_json = reference_urls_json
        session.add(draft)
        await session.flush()
        return draft

    async def list_by_user(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        limit: int = 50,
        offset: int = 0,
    ) -> list[VideoDraft]:
        """List drafts by user."""

        result = await session.execute(
            select(VideoDraft)
            .where(VideoDraft.user_id == user_id)
            .order_by(desc(VideoDraft.updated_at), desc(VideoDraft.id))
            .limit(limit)
            .offset(offset)
        )
        return list(result.scalars().all())

    async def get_by_id_and_user(
        self,
        *,
        session: AsyncSession,
        record_id: int,
        user_id: int,
    ) -> VideoDraft | None:
        """Get a single draft by id and user."""

        result = await session.execute(
            select(VideoDraft).where(
                VideoDraft.id == record_id,
                VideoDraft.user_id == user_id,
            )
        )
        return result.scalar_one_or_none()

    async def get_by_user_and_key(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        draft_key: str,
    ) -> VideoDraft | None:
        """Get a draft by user and draft_key."""

        result = await session.execute(
            select(VideoDraft).where(
                VideoDraft.user_id == user_id,
                VideoDraft.draft_key == draft_key,
            )
        )
        return result.scalar_one_or_none()
