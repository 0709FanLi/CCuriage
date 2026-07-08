"""Topic schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


TopicCategory = Literal[
    'recommended',
    'people',
    'behavior',
    'medical',
    'device',
    'nutrition',
    'custom',
]


class TopicPublic(BaseModel):
    """Topic response schema."""

    id: int
    title: str
    category: TopicCategory
    tags: list[str] = Field(default_factory=list)
    is_hot: bool = False
    is_trending: bool = False
    link_url: str | None = Field(default=None, description='Optional source link for this topic')
    template_link_url: str | None = Field(
        default=None,
        description='Optional playable template video link for template page',
    )


class TopicCreate(BaseModel):
    """Topic create request schema."""

    title: str = Field(min_length=1, max_length=255)
    category: TopicCategory
    tags: list[str] = Field(default_factory=list)
    is_hot: bool = False
    is_trending: bool = False
    link_url: str | None = Field(default=None, description='Optional source link for this topic')
    template_link_url: str | None = Field(
        default=None,
        description='Optional playable template video link for template page',
    )


class TopicUpdate(BaseModel):
    """Topic update request schema (partial update)."""

    title: str | None = Field(default=None, min_length=1, max_length=255)
    is_trending: bool | None = None
    link_url: str | None = Field(
        default=None,
        max_length=2048,
        description='Optional source link for this topic',
    )
    template_link_url: str | None = Field(
        default=None,
        max_length=2048,
        description='Optional playable template video link for template page',
    )


class TopicListResponse(BaseModel):
    """Topic list response schema."""

    items: list[TopicPublic]
    total: int = 0

