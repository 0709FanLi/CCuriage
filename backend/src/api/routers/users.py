"""User management endpoints (placeholder)."""

from __future__ import annotations

from fastapi import APIRouter

router = APIRouter()


@router.get('/')
async def list_users() -> dict[str, str]:
    """List users placeholder."""

    return {'message': 'not implemented'}

