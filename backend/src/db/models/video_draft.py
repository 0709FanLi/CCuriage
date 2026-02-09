"""Video draft record ORM model."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from db.base import Base


class VideoDraft(Base):
    """Stores a draft after script generation (before rendering)."""

    __tablename__ = 'video_drafts'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    draft_key: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)

    topic_title: Mapped[str | None] = mapped_column(String(255), nullable=True)
    topic_tags_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    template_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    template_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    thumbnail_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    script: Mapped[str | None] = mapped_column(Text, nullable=True)
    aspect_ratio: Mapped[str | None] = mapped_column(String(8), nullable=True)
    duration_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    asset_sources_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    reference_urls_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.current_timestamp(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.current_timestamp(),
        onupdate=func.current_timestamp(),
    )
