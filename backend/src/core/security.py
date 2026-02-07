"""Security utilities (JWT and password hashing)."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

import jwt
from passlib.context import CryptContext

from config.settings import get_settings
from utils.exceptions import AuthenticationError

_PASSWORD_CONTEXT = CryptContext(schemes=['bcrypt'], deprecated='auto')


def hash_password(password: str) -> str:
    """Hash plaintext password.

    Args:
        password: Plain text password.

    Returns:
        str: Password hash.
    """

    return _PASSWORD_CONTEXT.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify password against hash.

    Args:
        password: Plain text password.
        password_hash: Stored hash.

    Returns:
        bool: True if matches.
    """

    return _PASSWORD_CONTEXT.verify(password, password_hash)


def create_access_token(subject: str, expires_minutes: int | None = None) -> str:
    """Create a JWT access token.

    Args:
        subject: Subject identifier (e.g. user id).
        expires_minutes: Token TTL in minutes.

    Returns:
        str: Encoded JWT.
    """

    settings = get_settings()
    ttl = expires_minutes if expires_minutes is not None else settings.jwt_expires_minutes
    now = datetime.now(tz=timezone.utc)
    payload: dict[str, Any] = {
        'sub': subject,
        'iat': int(now.timestamp()),
        'exp': int((now + timedelta(minutes=ttl)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT.

    Args:
        token: Encoded JWT.

    Raises:
        AuthenticationError: If token invalid/expired.

    Returns:
        dict[str, Any]: Decoded payload.
    """

    settings = get_settings()
    try:
        return jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.PyJWTError as exc:  # pragma: no cover
        raise AuthenticationError('Invalid token') from exc

