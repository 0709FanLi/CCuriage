"""Hotspot endpoints (daily hotspots)."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from api.dependencies import get_db_session
from schemas.hotspot import HotspotItem, HotspotListResponse
from services.hotspot_cache_service import hotspot_cache_service
from services.hotspot_service import HotspotServiceError, fetch_hotspots_titles

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get('', response_model=HotspotListResponse)
async def get_hotspots(
    session: AsyncSession = Depends(get_db_session),
) -> HotspotListResponse:
    """Get today's hotspots list (title only)."""

    try:
        daily_summary, titles = await hotspot_cache_service.get_latest_or_trigger_refresh(
            session=session
        )
    except Exception:
        logger.exception('Unexpected error when reading hotspot cache')
        daily_summary, titles = '', []

    return HotspotListResponse(
        daily_summary=daily_summary,
        hotspots=[HotspotItem(title=t) for t in titles],
    )


@router.post('/refresh')
async def refresh_hotspots(
    session: AsyncSession = Depends(get_db_session),
) -> dict[str, int]:
    """Manually refresh hotspots snapshot (debug/admin)."""

    try:
        daily_summary, titles = await fetch_hotspots_titles()
    except HotspotServiceError:
        logger.exception('Hotspot manual refresh failed')
        return {'count': 0}

    await hotspot_cache_service._repo.create(  # noqa: SLF001 - internal helper for debug
        session=session,
        daily_summary=daily_summary,
        hotspots=[{'title': t} for t in titles],
    )
    await session.commit()
    return {'count': len(titles)}

