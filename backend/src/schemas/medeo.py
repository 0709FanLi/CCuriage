"""Medeo schemas."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class MedeoEnvelope(BaseModel):
    """Standard API response envelope."""

    code: int = 200
    message: str = 'success'
    data: Any


class MedeoVideoSettings(BaseModel):
    """Recipe video settings (subset)."""

    aspect_ratio: str | None = None
    duration_ms: int | None = None
    asset_sources: list[str] = Field(default_factory=list)


class MedeoRecipe(BaseModel):
    """Recipe item."""

    id: str
    name: str
    description: str | None = None
    thumb_storage_key: str | None = None
    video_storage_key: str | None = None
    highlight_video_storage_key: str | None = None
    thumb_url: str | None = None
    video_url: str | None = None
    highlight_video_url: str | None = None
    user_prompt: str | None = None
    video_settings: MedeoVideoSettings | None = None
    seq_num: int | None = None
    is_new: bool | None = None
    label: str | None = None
    status: str | None = None


class MedeoRecipeList(BaseModel):
    """Recipes list response from Medeo."""

    model_config = ConfigDict(populate_by_name=True)

    has_more: bool = False
    next_cursor: str | None = None
    items: list[MedeoRecipe] = Field(default_factory=list, alias='list')


class MedeoOrder(str):
    """Order."""

    asc = 'asc'
    desc = 'desc'


MedeoOrderLiteral = Literal['asc', 'desc']


class MedeoCreateFromUrlRequest(BaseModel):
    """Request to create Medeo media from a public URL."""

    url: str


class MedeoMediaJob(BaseModel):
    """Media creation job."""

    id: str
    state: str
    media_ids: list[str] | None = None


class MedeoInitiateSettings(BaseModel):
    """Settings for initiating video creation (subset)."""

    duration_ms: int = Field(ge=0, le=60_000)
    aspect_ratio: Literal['16:9', '9:16']
    recipe_id: str
    asset_sources: list[str] = Field(default_factory=list)
    voice_id: str | None = None
    video_style_id: str | None = None


class MedeoInitiateRequest(BaseModel):
    """Proxy initiate video creation request."""

    prompt: str = Field(min_length=1)
    settings: MedeoInitiateSettings
    media_ids: list[str] = Field(default_factory=list)
    reference_urls: list[str] = Field(default_factory=list)


class MedeoInitiateResponse(BaseModel):
    """Initiate response subset."""

    project_id: str | None = None
    video_draft_id: str | None = None
    chat_session_id: str


class MedeoLastTaskStatus(BaseModel):
    """Last task status response."""

    status: str
    video_draft_op_record_id: str | None = None
    debug: dict[str, Any] | None = None


class MedeoRenderJobRequest(BaseModel):
    """Create render job request."""

    video_draft_op_record_id: str


class MedeoRenderResult(BaseModel):
    """Render result."""

    url: str | None = None
    full_url: str | None = None
    metadata: dict[str, Any] | None = None


class MedeoRenderJobResponse(BaseModel):
    """Render job query response."""

    video_draft_op_record_id: str | None = None
    status: str | None = None
    result: MedeoRenderResult | None = None


class MedeoResolveMediaIdsRequest(BaseModel):
    """Resolve a list of reference URLs into Medeo media_ids."""

    reference_urls: list[str] = Field(default_factory=list)


class MedeoResolveMediaIdsResponse(BaseModel):
    """Resolved media ids."""

    media_ids: list[str] = Field(default_factory=list)

