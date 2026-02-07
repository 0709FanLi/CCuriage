"""Hotspot schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class HotspotItem(BaseModel):
    """Hotspot item (title only for now)."""

    title: str = Field(min_length=1)


class HotspotListResponse(BaseModel):
    """Hotspot list response (title only)."""

    daily_summary: str = ''
    hotspots: list[HotspotItem] = Field(default_factory=list)

