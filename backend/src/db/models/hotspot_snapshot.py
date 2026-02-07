"""Hotspot snapshot ORM model."""

from __future__ import annotations

from sqlalchemy import DateTime, Integer, Text, func
from sqlalchemy.dialects.mysql import JSON
from sqlalchemy.orm import Mapped, mapped_column

from db.base import Base


class HotspotSnapshot(Base):
    """Cached snapshot for daily hotspots."""

    __tablename__ = 'hotspot_snapshots'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    fetched_at: Mapped[object] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.current_timestamp(),
        index=True,
    )
    daily_summary: Mapped[str] = mapped_column(Text, nullable=False, default='')
    hotspots: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list)

