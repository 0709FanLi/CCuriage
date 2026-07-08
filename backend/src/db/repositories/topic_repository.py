"""Topic repository (CRUD access)."""

from __future__ import annotations
import json

from sqlalchemy import Select, and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models.topic import Topic


UNSET: object = object()


class TopicRepository:
    """Topic repository encapsulating all DB operations for topics."""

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
        """List topics with optional filters."""

        stmt: Select[tuple[Topic]] = select(Topic).order_by(Topic.id.desc())
        conditions = []

        if category:
            conditions.append(Topic.category == category)
        if category == "custom":
            if user_id is None:
                conditions.append(Topic.id == -1)
            else:
                conditions.append(Topic.user_id == user_id)
        elif user_id is None:
            conditions.append(Topic.category != "custom")
        else:
            conditions.append(
                (Topic.category != "custom") | (Topic.user_id == user_id)
            )
        if exclude_category:
            conditions.append(Topic.category != exclude_category)
        if secondary_tag:
            # MySQL JSON array contains check for one specific tag value.
            conditions.append(func.json_contains(Topic.tags, json.dumps([secondary_tag])) == 1)
        if query:
            q = f'%{query.strip()}%'
            conditions.append(Topic.title.ilike(q))
        if is_hot is not None:
            conditions.append(Topic.is_hot.is_(is_hot))
        if is_trending is not None:
            conditions.append(Topic.is_trending.is_(is_trending))
        if has_video is True:
            conditions.append(Topic.source_ref.isnot(None))
        elif has_video is False:
            conditions.append(Topic.source_ref.is_(None))
        if source:
            conditions.append(Topic.source == source)

        if conditions:
            stmt = stmt.where(and_(*conditions))

        # Get total count
        count_stmt = select(func.count()).select_from(Topic)
        if conditions:
            count_stmt = count_stmt.where(and_(*conditions))
        total = (await session.execute(count_stmt)).scalar_one()

        stmt = stmt.limit(limit).offset(offset)
        result = await session.execute(stmt)
        return list(result.scalars().all()), total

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

        topic = Topic(
            user_id=user_id,
            title=title,
            category=category,
            tags=tags or [],
            is_hot=is_hot,
            is_trending=is_trending,
            source=source,
            source_ref=source_ref,
            template_ref=template_ref,
        )
        session.add(topic)
        await session.flush()
        return topic

    async def get_topic_by_id(self, session: AsyncSession, topic_id: int) -> Topic | None:
        """Fetch a topic by id."""

        return await session.get(Topic, topic_id)

    async def update_topic(
        self,
        session: AsyncSession,
        *,
        topic: Topic,
        title: str | None = None,
        is_trending: bool | None = None,
        source_ref: str | None | object = UNSET,
        template_ref: str | None | object = UNSET,
    ) -> Topic:
        """Update mutable topic fields and flush."""

        if title is not None:
            topic.title = title
        if is_trending is not None:
            topic.is_trending = is_trending
        if source_ref is not UNSET:
            # Explicitly allow clearing the link by setting NULL.
            topic.source_ref = source_ref  # type: ignore[assignment]
        if template_ref is not UNSET:
            topic.template_ref = template_ref  # type: ignore[assignment]

        session.add(topic)
        await session.flush()
        return topic

    async def delete_topic(self, session: AsyncSession, topic: Topic) -> None:
        """Delete a topic."""
        
        await session.delete(topic)
        await session.flush()

