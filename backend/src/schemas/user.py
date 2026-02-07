"""User schemas."""

from __future__ import annotations

from pydantic import BaseModel, EmailStr, Field


class UserPublic(BaseModel):
    """Public user representation."""

    id: int
    email: EmailStr
    is_admin: bool


class UserCreate(BaseModel):
    """User creation payload."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

