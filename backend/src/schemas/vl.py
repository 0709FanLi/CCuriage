"""Video understanding (Qwen-VL) schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field

from schemas.vl_social import GenerateSocialKitResponse
from schemas.volc_audit import VideoAuditStatusResponse


class AnalyzeVideoRequest(BaseModel):
    """Request body for video analysis."""

    video_url: str = Field(min_length=1, description='Publicly accessible video URL')
    fps: float | None = Field(
        default=None,
        ge=0.1,
        le=10.0,
        description='Frame sampling fps (interval is 1/fps seconds)',
    )


class AnalyzeVideoResponse(BaseModel):
    """Parsed video analysis result."""

    voiceover_script: str = Field(default='', description='Extracted narration/voiceover')
    analysis: str = Field(default='', description='Model analysis output')
    raw: str = Field(default='', description='Raw model output text')
    used_model: str = Field(default='', description='Model id used')


class VideoAiCacheResponse(BaseModel):
    """Video AI cache response."""

    video_url: str = Field(min_length=1)
    analysis: AnalyzeVideoResponse | None = Field(default=None)
    social_kit: GenerateSocialKitResponse | None = Field(default=None)
    audit_task_id: str | None = Field(default=None)
    audit_status: VideoAuditStatusResponse | None = Field(default=None)

