"""User repository (CRUD access)."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from db.models.user import User


class UserRepository:
    """User repository encapsulating all DB operations for users."""

    async def get_by_id(self, session: AsyncSession, user_id: int) -> User | None:
        """Get a user by id.

        Args:
            session: Async SQLAlchemy session.
            user_id: User id.

        Returns:
            User | None: User if found.
        """

        result = await session.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()

    async def get_by_email(self, session: AsyncSession, email: str) -> User | None:
        """Get a user by email.

        Args:
            session: Async SQLAlchemy session.
            email: Email address.

        Returns:
            User | None: User if found.
        """

        result = await session.execute(select(User).where(User.email == email))
        return result.scalar_one_or_none()

