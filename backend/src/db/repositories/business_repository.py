"""Business repository (CRUD access)."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models.business import Business


class BusinessRepository:
    """Business repository encapsulating all DB operations for business data."""

    async def list(self, session: AsyncSession, limit: int = 50, offset: int = 0) -> list[Business]:
        """List business records.

        Args:
            session: Async SQLAlchemy session.
            limit: Page size.
            offset: Offset.

        Returns:
            list[Business]: Records.
        """

        result = await session.execute(
            select(Business).order_by(Business.id.desc()).limit(limit).offset(offset)
        )
        return list(result.scalars().all())

