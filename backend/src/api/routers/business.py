"""Business endpoints (placeholder)."""

from __future__ import annotations

from fastapi import APIRouter

router = APIRouter()


@router.get('/')
async def business_root() -> dict[str, str]:
    """Business root placeholder."""

    return {'message': 'not implemented'}

