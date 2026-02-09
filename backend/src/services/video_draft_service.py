"""Video draft service."""

from __future__ import annotations

import json

from sqlalchemy.ext.asyncio import AsyncSession

from db.models.video_draft import VideoDraft
from db.repositories.video_draft_repository import VideoDraftRepository
from utils.exceptions import NotFoundError


class VideoDraftService:
    """Business logic for draft records."""

    def __init__(self, repo: VideoDraftRepository) -> None:
        self._repo = repo

    @staticmethod
    def _dump_list(values: list[str] | None) -> str | None:
        if values is None:
            return None
        return json.dumps(values, ensure_ascii=False)

    @staticmethod
    def _load_list(payload: str | None) -> list[str]:
        if not payload:
            return []
        try:
            data = json.loads(payload)
        except json.JSONDecodeError:
            return []
        if isinstance(data, list):
            return [str(x) for x in data]
        return []

    async def create_draft(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        draft_key: str | None,
        topic_title: str | None,
        topic_tags: list[str] | None,
        template_id: str | None,
        template_name: str | None,
        thumbnail_url: str | None,
        script: str | None,
        aspect_ratio: str | None,
        duration_seconds: int | None,
        asset_sources: list[str] | None,
        reference_urls: list[str] | None,
    ) -> VideoDraft:
        """Create a new draft."""

        return await self._repo.create(
            session=session,
            user_id=user_id,
            draft_key=draft_key,
            topic_title=topic_title,
            topic_tags_json=self._dump_list(topic_tags),
            template_id=template_id,
            template_name=template_name,
            thumbnail_url=thumbnail_url,
            script=script,
            aspect_ratio=aspect_ratio,
            duration_seconds=duration_seconds,
            asset_sources_json=self._dump_list(asset_sources),
            reference_urls_json=self._dump_list(reference_urls),
        )

    async def update_draft(
        self,
        *,
        session: AsyncSession,
        record_id: int,
        user_id: int,
        draft_key: str | None,
        topic_title: str | None,
        topic_tags: list[str] | None,
        template_id: str | None,
        template_name: str | None,
        thumbnail_url: str | None,
        script: str | None,
        aspect_ratio: str | None,
        duration_seconds: int | None,
        asset_sources: list[str] | None,
        reference_urls: list[str] | None,
    ) -> VideoDraft:
        """Update a draft by id."""

        row = await self._repo.get_by_id_and_user(
            session=session, record_id=record_id, user_id=user_id
        )
        if not row:
            raise NotFoundError('Draft not found')
        return await self._repo.update(
            session=session,
            draft=row,
            draft_key=draft_key,
            topic_title=topic_title,
            topic_tags_json=self._dump_list(topic_tags),
            template_id=template_id,
            template_name=template_name,
            thumbnail_url=thumbnail_url,
            script=script,
            aspect_ratio=aspect_ratio,
            duration_seconds=duration_seconds,
            asset_sources_json=self._dump_list(asset_sources),
            reference_urls_json=self._dump_list(reference_urls),
        )

    async def list_user_drafts(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        limit: int,
        offset: int,
    ) -> list[VideoDraft]:
        """List drafts for user."""

        rows = await self._repo.list_by_user(
            session=session, user_id=user_id, limit=limit, offset=offset
        )
        seen: set[str] = set()
        unique_rows: list[VideoDraft] = []
        for row in rows:
            key = row.draft_key if row.draft_key else f"id:{row.id}"
            if key in seen:
                continue
            seen.add(key)
            unique_rows.append(row)
        return unique_rows

    async def get_by_key(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        draft_key: str,
    ) -> VideoDraft | None:
        """Get a draft by user and key."""

        return await self._repo.get_by_user_and_key(
            session=session, user_id=user_id, draft_key=draft_key
        )

    async def get_by_id(
        self,
        *,
        session: AsyncSession,
        record_id: int,
        user_id: int,
    ) -> VideoDraft | None:
        """Get a draft by id and user."""

        return await self._repo.get_by_id_and_user(
            session=session, record_id=record_id, user_id=user_id
        )

    def to_topic_tags(self, row: VideoDraft) -> list[str]:
        return self._load_list(row.topic_tags_json)

    def to_asset_sources(self, row: VideoDraft) -> list[str]:
        return self._load_list(row.asset_sources_json)

    def to_reference_urls(self, row: VideoDraft) -> list[str]:
        return self._load_list(row.reference_urls_json)


video_draft_service = VideoDraftService(VideoDraftRepository())
