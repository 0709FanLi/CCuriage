"""Authentication dependencies (JWT bearer)."""

from __future__ import annotations

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from api.dependencies import get_db_session
from core.security import decode_token
from db.models.user import User
from db.repositories.user_repository import UserRepository
from utils.exceptions import AuthenticationError

_bearer = HTTPBearer(auto_error=False)
_user_repo = UserRepository()


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: AsyncSession = Depends(get_db_session),
) -> User:
    """Get current user from JWT token."""

    if not credentials or not credentials.credentials:
        raise AuthenticationError('Missing token')
    payload = decode_token(credentials.credentials)
    sub = payload.get('sub')
    if not sub:
        raise AuthenticationError('Invalid token')
    try:
        user_id = int(sub)
    except Exception as exc:  # pragma: no cover
        raise AuthenticationError('Invalid token') from exc

    user = await _user_repo.get_by_id(session=session, user_id=user_id)
    if not user:
        raise AuthenticationError('User not found')
    return user


async def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    session: AsyncSession = Depends(get_db_session),
) -> User | None:
    """Best-effort user resolution (returns None if missing/invalid)."""

    if not credentials or not credentials.credentials:
        return None
    try:
        payload = decode_token(credentials.credentials)
        sub = payload.get('sub')
        if not sub:
            return None
        user_id = int(sub)
    except Exception:
        return None
    user = await _user_repo.get_by_id(session=session, user_id=user_id)
    return user

