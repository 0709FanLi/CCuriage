"""Business schemas."""

from __future__ import annotations

from pydantic import BaseModel, Field


class BusinessCreate(BaseModel):
    """Business creation payload (example)."""

    title: str = Field(min_length=1, max_length=255)
    content: str = Field(min_length=1)


class BusinessPublic(BaseModel):
    """Public business representation."""

    id: int
    title: str
    content: str

