"""Volcengine video audit schemas."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class CreateVideoAuditTaskRequest(BaseModel):
    """Create video audit task request (URL direct)."""

    video_url: str = Field(min_length=1, description='Publicly accessible video URL')


class CreateVideoAuditTaskResponse(BaseModel):
    """Create video audit task response."""

    task_id: str = Field(min_length=1)


class VideoAuditStatusResponse(BaseModel):
    """Audit status stored by backend (updated via callback)."""

    task_id: str = Field(min_length=1)
    status: str = Field(description='pending/success/fail')
    compliant: bool | None = Field(default=None)
    involve_dimension: list[str] = Field(default_factory=list)
    raw: dict[str, Any] | None = Field(default=None)
    age_seconds: int | None = Field(default=None, description='Age in seconds since task created')

