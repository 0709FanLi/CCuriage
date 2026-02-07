"""Video AI cache ORM model (analysis/social kit)."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from db.base import Base


class VideoAiCache(Base):
    """Cache for video analysis and social kit results."""

    __tablename__ = 'video_ai_cache'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    video_url: Mapped[str] = mapped_column(String(512), nullable=False, unique=True)
    analysis_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    social_kit_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    audit_task_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    audit_status_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.current_timestamp(),
        onupdate=func.current_timestamp(),
    )
