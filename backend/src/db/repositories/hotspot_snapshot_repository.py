"""Hotspot snapshot repository."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models.hotspot_snapshot import HotspotSnapshot


class HotspotSnapshotRepository:
    """Repository for cached hotspot snapshots."""

    async def get_latest(self, session: AsyncSession) -> HotspotSnapshot | None:
        result = await session.execute(
            select(HotspotSnapshot).order_by(HotspotSnapshot.fetched_at.desc()).limit(1)
        )
        return result.scalar_one_or_none()

    async def create(
        self,
        session: AsyncSession,
        *,
        daily_summary: str,
        hotspots: list[dict],
    ) -> HotspotSnapshot:
        snapshot = HotspotSnapshot(daily_summary=daily_summary, hotspots=hotspots)
        session.add(snapshot)
        await session.flush()
        return snapshot

