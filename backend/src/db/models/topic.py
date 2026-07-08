"""Topic ORM model."""

from __future__ import annotations

from sqlalchemy import Boolean, DateTime, Integer, String, Text, func
from sqlalchemy.dialects.mysql import JSON
from sqlalchemy.orm import Mapped, mapped_column

from db.base import Base


class Topic(Base):
    """Topic model for inspiration selection."""

    __tablename__ = 'topics'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(32), nullable=False, index=True)

    tags: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    is_hot: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    is_trending: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)

    source: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    source_ref: Mapped[str | None] = mapped_column(Text, nullable=True)
    template_ref: Mapped[str | None] = mapped_column(Text, nullable=True)

    created_at: Mapped[object] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.current_timestamp(),
    )

