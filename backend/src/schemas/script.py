"""Script generation schemas."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class GenerateScriptRequest(BaseModel):
    """Request body for script generation."""

    inspiration: str = Field(min_length=1)
    prompt: str | None = Field(
        default=None,
        description='Optional full prompt override for script generation.',
        max_length=20000,
    )
    style: str = Field(default='storytelling')
    totalDuration: int = Field(ge=1, le=60, description='Total duration in seconds.')
    segmentDuration: int = Field(
        default=4,
        ge=4,
        le=30,
        description='Segment duration in seconds (optional).',
    )
    projectId: int | None = None
    generationMode: str = Field(default='step_by_step')
    referenceImageUrls: list[str] = Field(default_factory=list)
    enableSearch: bool = False


class GenerateScriptResponse(BaseModel):
    """Response payload for generated script."""

    script: str
    meta: dict[str, Any] = Field(default_factory=dict)


class ScriptPromptPublic(BaseModel):
    """Current script prompt template for user."""

    prompt: str


class ScriptPromptUpdateRequest(BaseModel):
    """Update request for user's script prompt template."""

    prompt: str = Field(
        default='',
        max_length=20000,
        description='Empty string resets to server default template.',
    )

