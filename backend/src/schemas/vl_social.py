"""Social kit generation schemas based on video analysis."""

from __future__ import annotations

from pydantic import BaseModel, Field


class GenerateSocialKitRequest(BaseModel):
    """Request body for social kit generation."""

    video_url: str | None = Field(default=None, description='Video URL for caching')
    voiceover_script: str = Field(default='', description='Voiceover/narration text')
    analysis: str = Field(default='', description='Video analysis text')
    topic_title: str | None = Field(default=None, description='Optional selected topic title')
    topic_tags: list[str] = Field(default_factory=list, description='Optional topic tags')


class SocialTitles(BaseModel):
    """Three-title strategy outputs."""

    title_a: str = Field(default='', description='Curiosity/warning style title')
    title_b: str = Field(default='', description='How-to/solution style title')
    title_c: str = Field(default='', description='Resonance/anti-myth style title')


class GenerateSocialKitResponse(BaseModel):
    """Social kit response."""

    titles: SocialTitles
    caption: str = Field(default='', description='Publish caption')
    tags: list[str] = Field(default_factory=list, description='Recommended tags')
    used_model: str = Field(default='', description='Model id used')
    raw: str = Field(default='', description='Raw LLM output text')

