"""Templated schemas."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class TemplatedEnvelope(BaseModel):
    """Standard API envelope."""

    code: int = 200
    message: str = 'success'
    data: Any


class TemplatedTemplatePublic(BaseModel):
    """Template public fields used by frontend."""

    id: str
    name: str
    width: int | None = None
    height: int | None = None
    thumbnail_url: str | None = Field(default=None, alias='thumbnailUrl')


class TemplatedTemplateListResponse(BaseModel):
    """List response wrapper."""

    items: list[TemplatedTemplatePublic] = Field(default_factory=list)


class TemplatedDownloadEvent(BaseModel):
    """Webhook payload for download action."""

    action: str | None = None
    template_id: str | None = Field(default=None, alias='templateId')
    render_id: str | None = Field(default=None, alias='renderId')
    render_url: str | None = Field(default=None, alias='renderUrl')
    # NOTE: templated webhook may send metadata as an object OR as a base64 string.
    metadata: Any | None = None


class ImageHistoryItem(BaseModel):
    """Image history item."""

    id: int
    template_id: str | None = None
    template_name: str | None = None
    thumbnail_url: str | None = None
    oss_url: str
    created_at: str


class ImageHistoryListResponse(BaseModel):
    """Image history list response."""

    items: list[ImageHistoryItem] = Field(default_factory=list)


class CreateVideoHistoryRequest(BaseModel):
    """Create video history request (server-side transfer to OSS)."""

    video_url: str = Field(min_length=1, description='Publicly accessible video URL')
    topic_title: str | None = Field(default=None, description='Topic title for display')
    template_id: str | None = Field(default=None, description='Recipe/template id')
    template_name: str | None = Field(default=None, description='Recipe/template name')
    thumbnail_url: str | None = Field(default=None, description='Thumbnail url for history card')
    script: str | None = Field(default=None, description='Script text for history detail')


class CreateVideoHistoryResponse(BaseModel):
    """Create video history response."""

    id: int
    oss_url: str


class VideoHistoryItem(BaseModel):
    """Video history item."""

    id: int
    topic_title: str | None = None
    template_id: str | None = None
    template_name: str | None = None
    thumbnail_url: str | None = None
    script: str | None = None
    source_url: str | None = None
    oss_url: str
    created_at: str


class VideoHistoryListResponse(BaseModel):
    """Video history list response."""

    items: list[VideoHistoryItem] = Field(default_factory=list)

