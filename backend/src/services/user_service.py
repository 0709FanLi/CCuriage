"""User service (business logic for users)."""

from __future__ import annotations

import anyio
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core.security import create_access_token, hash_password, verify_password
from db.models.user import User
from db.repositories.user_repository import UserRepository
from utils.exceptions import AuthenticationError, ValidationError


class UserService:
    """User service implementing user-related business logic."""

    def __init__(self, user_repository: UserRepository | None = None) -> None:
        self._user_repository = user_repository or UserRepository()

    async def is_email_registered(self, session: AsyncSession, email: str) -> bool:
        """Check whether an email has already been registered."""

        existing = await self._user_repository.get_by_email(session=session, email=email)
        return existing is not None

    async def register_user(self, session: AsyncSession, email: str, password: str) -> User:
        """Register a new user.

        Args:
            session: Async SQLAlchemy session.
            email: User email.
            password: Plaintext password.

        Raises:
            ValidationError: If email already exists or insert fails.

        Returns:
            User: Created user.
        """

        existing = await self._user_repository.get_by_email(session=session, email=email)
        if existing is not None:
            raise ValidationError('该邮箱已注册')

        password_hash = await anyio.to_thread.run_sync(hash_password, password)
        user = User(email=email, password_hash=password_hash, is_admin=False)
        session.add(user)
        try:
            await session.commit()
        except IntegrityError as exc:
            await session.rollback()
            raise ValidationError('该邮箱已注册') from exc

        await session.refresh(user)
        return user

    async def login_user(self, session: AsyncSession, email: str, password: str) -> tuple[str, User]:
        """Login user and return JWT + user.

        Args:
            session: Async SQLAlchemy session.
            email: User email.
            password: Plaintext password.

        Raises:
            AuthenticationError: If user not found or password mismatch.

        Returns:
            tuple[str, User]: (access_token, user)
        """

        user = await self._user_repository.get_by_email(session=session, email=email)
        if user is None:
            raise AuthenticationError('账号或密码错误')
        is_valid = await anyio.to_thread.run_sync(
            verify_password, password, user.password_hash
        )
        if not is_valid:
            raise AuthenticationError('账号或密码错误')

        token = create_access_token(subject=str(user.id))
        return token, user

    async def reset_password(
        self,
        session: AsyncSession,
        *,
        email: str,
        password: str,
    ) -> User:
        """Reset user password by email.

        Args:
            session: Async SQLAlchemy session.
            email: User email.
            password: New plaintext password.

        Raises:
            ValidationError: If user not found.

        Returns:
            User: Updated user.
        """

        user = await self._user_repository.get_by_email(session=session, email=email)
        if user is None:
            raise ValidationError('该邮箱未注册')

        user.password_hash = await anyio.to_thread.run_sync(hash_password, password)
        session.add(user)
        await session.commit()
        await session.refresh(user)
        return user

