"""Templated download record ORM model."""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from db.base import Base


class TemplatedDownload(Base):
    """Stores a persisted render downloaded via Templated webhook."""

    __tablename__ = 'templated_downloads'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, nullable=False, index=True)

    template_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    template_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    thumbnail_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    render_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    render_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    oss_object_key: Mapped[str] = mapped_column(String(512), nullable=False)
    oss_url: Mapped[str] = mapped_column(Text, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.current_timestamp(),
    )

