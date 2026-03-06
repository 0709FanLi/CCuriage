"""FastAPI dependency providers."""

from __future__ import annotations

from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession

from config.settings import Settings, get_settings
from db.session import get_async_session


def get_app_settings() -> Settings:
    """Provide application settings via dependency injection."""

    return get_settings()


async def get_db_session() -> AsyncIterator[AsyncSession]:
    """Provide a request-scoped DB session with auto-commit.

    - Commit on successful request handling.
    - Roll back on exception.

    This ensures repository/service writes (flush) are persisted unless an error occurs.
    """

    async for session in get_async_session():
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def get_db_session_readonly() -> AsyncIterator[AsyncSession]:
    """Provide a request-scoped DB session for read-only access.

    This dependency never commits. It rolls back at the end of the request to
    close any implicit transaction started by SELECT statements.
    """

    async for session in get_async_session():
        try:
            yield session
        finally:
            await session.rollback()

