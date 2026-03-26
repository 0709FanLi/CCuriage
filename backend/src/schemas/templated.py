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
    skip_transfer: bool = Field(default=False, description='Skip uploading to OSS if already on OSS')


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


class CreateVideoDraftRequest(BaseModel):
    """Create a draft after script generation."""

    draft_key: str | None = Field(default=None, description='Client draft key')
    topic_title: str | None = Field(default=None, description='Topic title for display')
    topic_tags: list[str] = Field(default_factory=list, description='Topic tags')
    template_id: str | None = Field(default=None, description='Recipe/template id')
    template_name: str | None = Field(default=None, description='Recipe/template name')
    thumbnail_url: str | None = Field(default=None, description='Thumbnail url for history card')
    script: str | None = Field(default=None, description='Script text')
    aspect_ratio: str | None = Field(default=None, description='Aspect ratio')
    duration_seconds: int | None = Field(default=None, description='Script duration seconds')
    asset_sources: list[str] = Field(default_factory=list, description='Asset source keys')
    reference_urls: list[str] = Field(default_factory=list, description='Reference urls')


class UpdateVideoDraftRequest(BaseModel):
    """Update a draft by id."""

    draft_key: str | None = None
    topic_title: str | None = None
    topic_tags: list[str] | None = None
    template_id: str | None = None
    template_name: str | None = None
    thumbnail_url: str | None = None
    script: str | None = None
    aspect_ratio: str | None = None
    duration_seconds: int | None = None
    asset_sources: list[str] | None = None
    reference_urls: list[str] | None = None


class VideoDraftItem(BaseModel):
    """Video draft list item."""

    id: int
    draft_key: str | None = None
    topic_title: str | None = None
    topic_tags: list[str] = Field(default_factory=list)
    template_id: str | None = None
    template_name: str | None = None
    thumbnail_url: str | None = None
    script: str | None = None
    aspect_ratio: str | None = None
    duration_seconds: int | None = None
    asset_sources: list[str] = Field(default_factory=list)
    reference_urls: list[str] = Field(default_factory=list)
    created_at: str
    updated_at: str


class VideoDraftListResponse(BaseModel):
    """Video draft list response."""

    items: list[VideoDraftItem] = Field(default_factory=list)

