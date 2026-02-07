"""Hotspot cache service.

Strategy:
- GET /hotspots returns latest cached snapshot immediately.
- If cache is missing, trigger a best-effort refresh in background.
"""

from __future__ import annotations

import asyncio
import logging

from sqlalchemy.ext.asyncio import AsyncSession

from db.repositories.hotspot_snapshot_repository import HotspotSnapshotRepository
from services.hotspot_service import HotspotServiceError, fetch_hotspots_titles

logger = logging.getLogger(__name__)


class HotspotCacheService:
    """Hotspot cache orchestrator."""

    def __init__(self) -> None:
        self._repo = HotspotSnapshotRepository()
        self._refresh_task: asyncio.Task[None] | None = None
        self._last_trigger_ts: float = 0.0

    async def get_latest_or_trigger_refresh(
        self, session: AsyncSession
    ) -> tuple[str, list[str]]:
        """Return cached hotspots; if missing, trigger refresh and return empty."""

        latest = await self._repo.get_latest(session=session)
        if latest:
            titles = [
                str(item.get('title')).strip()
                for item in (latest.hotspots or [])
                if isinstance(item, dict) and str(item.get('title') or '').strip()
            ]
            return str(latest.daily_summary or ''), titles

        # No cache: trigger refresh without blocking page rendering (deduplicated)
        now = asyncio.get_running_loop().time()
        if (self._refresh_task is None or self._refresh_task.done()) and (
            now - self._last_trigger_ts > 30.0
        ):
            self._last_trigger_ts = now
            self._refresh_task = asyncio.create_task(self._refresh_in_background())

        return '', []

    async def _refresh_in_background(self) -> None:
        """Best-effort refresh task (no exception bubbles)."""

        from db.session import get_sessionmaker  # local import to avoid cycles

        try:
            daily_summary, titles = await fetch_hotspots_titles()
        except HotspotServiceError:
            logger.exception('Hotspot refresh failed')
            return
        except Exception:
            logger.exception('Unexpected hotspot refresh error')
            return

        hotspots = [{'title': t} for t in titles]
        sessionmaker = get_sessionmaker()
        async with sessionmaker() as session:
            await self._repo.create(
                session=session, daily_summary=daily_summary, hotspots=hotspots
            )
            await session.commit()
            logger.info('Hotspot snapshot refreshed count=%s', len(titles))


hotspot_cache_service = HotspotCacheService()

