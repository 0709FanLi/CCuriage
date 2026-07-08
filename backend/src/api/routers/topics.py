"""Topic endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth_dependencies import get_current_user, get_optional_user
from api.dependencies import get_db_session
from db.models.user import User
from db.repositories.topic_repository import UNSET
from schemas.topic import TopicCreate, TopicListResponse, TopicPublic, TopicUpdate
from services.topic_service import TopicService

router = APIRouter()
_topic_service = TopicService()


@router.get('', response_model=TopicListResponse)
async def list_topics(
    category: str | None = None,
    secondary_tag: str | None = Query(default=None, alias='secondaryTag'),
    exclude_category: str | None = Query(default=None, alias='excludeCategory'),
    query: str | None = Query(default=None, alias='q'),
    is_hot: bool | None = Query(default=None, alias='isHot'),
    is_trending: bool | None = Query(default=None, alias='isTrending'),
    has_video: bool | None = Query(default=None, alias='hasVideo'),
    source: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    session: AsyncSession = Depends(get_db_session),
    user: User | None = Depends(get_optional_user),
) -> TopicListResponse:
    """List topics (supports category/search filters)."""

    items, total = await _topic_service.list_topics(
        session=session,
        category=category,
        secondary_tag=secondary_tag,
        exclude_category=exclude_category,
        query=query,
        is_hot=is_hot,
        is_trending=is_trending,
        has_video=has_video,
        source=source,
        user_id=int(user.id) if user else None,
        limit=limit,
        offset=offset,
    )
    return TopicListResponse(
        items=[
            TopicPublic(
                id=t.id,
                title=t.title,
                category=t.category,  # type: ignore[arg-type]
                tags=t.tags or [],
                is_hot=t.is_hot,
                is_trending=t.is_trending,
                link_url=t.source_ref,
                template_link_url=t.template_ref,
            )
            for t in items
        ],
        total=total,
    )


@router.post('', response_model=TopicPublic)
async def create_topic(
    payload: TopicCreate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> TopicPublic:
    """Create a topic."""

    topic = await _topic_service.create_topic(
        session=session,
        title=payload.title.strip(),
        category=payload.category,
        tags=payload.tags,
        is_hot=payload.is_hot,
        is_trending=payload.is_trending,
        source='user',
        source_ref=payload.link_url,
        template_ref=payload.template_link_url,
        user_id=int(user.id),
    )
    return TopicPublic(
        id=topic.id,
        title=topic.title,
        category=topic.category,  # type: ignore[arg-type]
        tags=topic.tags or [],
        is_hot=topic.is_hot,
        is_trending=topic.is_trending,
        link_url=topic.source_ref,
        template_link_url=topic.template_ref,
    )


@router.patch('/{topic_id}', response_model=TopicPublic)
async def update_topic(
    topic_id: int,
    payload: TopicUpdate,
    session: AsyncSession = Depends(get_db_session),
) -> TopicPublic:
    """Update a topic (partial)."""

    source_ref = payload.link_url if 'link_url' in payload.model_fields_set else UNSET
    template_ref = (
        payload.template_link_url
        if 'template_link_url' in payload.model_fields_set
        else UNSET
    )
    topic = await _topic_service.update_topic(
        session=session,
        topic_id=topic_id,
        title=payload.title,
        is_trending=payload.is_trending,
        source_ref=source_ref,
        template_ref=template_ref,
    )
    await session.commit()
    return TopicPublic(
        id=topic.id,
        title=topic.title,
        category=topic.category,  # type: ignore[arg-type]
        tags=topic.tags or [],
        is_hot=topic.is_hot,
        is_trending=topic.is_trending,
        link_url=topic.source_ref,
        template_link_url=topic.template_ref,
    )


@router.delete('/{topic_id}')
async def delete_topic(
    topic_id: int,
    session: AsyncSession = Depends(get_db_session),
) -> dict[str, str]:
    """Delete a topic."""

    await _topic_service.delete_topic(session=session, topic_id=topic_id)
    await session.commit()
    return {'status': 'ok'}

