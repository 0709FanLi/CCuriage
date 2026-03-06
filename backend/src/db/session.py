"""Database engine and session management (async)."""

from __future__ import annotations

from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from config.settings import get_settings


def _create_engine() -> AsyncEngine:
    settings = get_settings()
    if not settings.db_dsn:
        raise RuntimeError('APP_DB_DSN is required for database connection')

    return create_async_engine(
        settings.db_dsn,
        pool_pre_ping=True,
        pool_recycle=settings.db_pool_recycle_seconds,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_timeout=settings.db_pool_timeout_seconds,
    )


_ENGINE: AsyncEngine | None = None
_SESSIONMAKER: async_sessionmaker[AsyncSession] | None = None


def get_engine() -> AsyncEngine:
    """Get (and lazily initialize) the async engine."""

    global _ENGINE  # noqa: PLW0603 - module-level singleton for engine is ok
    if _ENGINE is None:
        _ENGINE = _create_engine()
    return _ENGINE


def get_sessionmaker() -> async_sessionmaker[AsyncSession]:
    """Get (and lazily initialize) the sessionmaker."""

    global _SESSIONMAKER  # noqa: PLW0603 - module-level singleton is ok
    if _SESSIONMAKER is None:
        _SESSIONMAKER = async_sessionmaker(
            bind=get_engine(),
            expire_on_commit=False,
            autoflush=False,
            autocommit=False,
        )
    return _SESSIONMAKER


async def get_async_session() -> AsyncIterator[AsyncSession]:
    """Yield an async SQLAlchemy session for request scope."""

    sessionmaker = get_sessionmaker()
    async with sessionmaker() as session:
        yield session

