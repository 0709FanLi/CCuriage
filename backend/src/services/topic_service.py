"""Topic service (business logic)."""

from __future__ import annotations

from sqlalchemy.ext.asyncio import AsyncSession

from db.repositories.topic_repository import TopicRepository, UNSET
from db.models.topic import Topic
from utils.exceptions import NotFoundError, ValidationError


class TopicService:
    """Service layer for topics."""

    def __init__(self) -> None:
        self._repo = TopicRepository()

    async def list_topics(
        self,
        session: AsyncSession,
        *,
        category: str | None = None,
        secondary_tag: str | None = None,
        exclude_category: str | None = None,
        query: str | None = None,
        is_hot: bool | None = None,
        is_trending: bool | None = None,
        has_video: bool | None = None,
        source: str | None = None,
        user_id: int | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[Topic], int]:
        """List topics."""

        return await self._repo.list_topics(
            session=session,
            category=category,
            secondary_tag=secondary_tag,
            exclude_category=exclude_category,
            query=query,
            is_hot=is_hot,
            is_trending=is_trending,
            has_video=has_video,
            source=source,
            user_id=user_id,
            limit=limit,
            offset=offset,
        )

    async def create_topic(
        self,
        session: AsyncSession,
        *,
        title: str,
        category: str,
        tags: list[str] | None = None,
        is_hot: bool = False,
        is_trending: bool = False,
        source: str | None = None,
        source_ref: str | None = None,
        template_ref: str | None = None,
        user_id: int | None = None,
    ) -> Topic:
        """Create a topic."""

        return await self._repo.create_topic(
            session=session,
            title=title,
            category=category,
            tags=tags,
            is_hot=is_hot,
            is_trending=is_trending,
            source=source,
            source_ref=source_ref,
            template_ref=template_ref,
            user_id=user_id,
        )

    async def update_topic(
        self,
        session: AsyncSession,
        *,
        topic_id: int,
        title: str | None = None,
        is_trending: bool | None = None,
        source_ref: str | None | object = UNSET,
        template_ref: str | None | object = UNSET,
    ) -> Topic:
        """Partially update a topic."""

        topic = await self._repo.get_topic_by_id(session=session, topic_id=topic_id)
        if not topic:
            raise NotFoundError(f'topic not found: {topic_id}')

        normalized_title = None
        if title is not None:
            normalized_title = title.strip()
            if not normalized_title:
                raise ValidationError('title cannot be empty')

        return await self._repo.update_topic(
            session=session,
            topic=topic,
            title=normalized_title,
            is_trending=is_trending,
            source_ref=source_ref,
            template_ref=template_ref,
        )

    async def delete_topic(
        self,
        session: AsyncSession,
        *,
        topic_id: int,
    ) -> None:
        """Delete a topic."""
        
        topic = await self._repo.get_topic_by_id(session=session, topic_id=topic_id)
        if not topic:
            raise NotFoundError(f'topic not found: {topic_id}')
            
        await self._repo.delete_topic(session=session, topic=topic)

