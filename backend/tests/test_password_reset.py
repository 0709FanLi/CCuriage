"""Tests for password reset flow."""

from __future__ import annotations

import asyncio

import pytest

from core.security import verify_password
from services.user_service import UserService
from utils.exceptions import ValidationError


class _FakeSession:
    """Minimal async session stub for tests."""

    def __init__(self) -> None:
        self.committed = False
        self.refreshed = False
        self.added = False

    async def commit(self) -> None:
        self.committed = True

    async def refresh(self, _user) -> None:  # type: ignore[no-untyped-def]
        self.refreshed = True

    def add(self, _user) -> None:  # type: ignore[no-untyped-def]
        self.added = True


class _FakeUser:
    """Simple user stub."""

    def __init__(self, email: str, password_hash: str) -> None:
        self.email = email
        self.password_hash = password_hash


class _FakeUserRepository:
    """Minimal user repository stub."""

    def __init__(self, user: _FakeUser | None) -> None:
        self._user = user

    async def get_by_email(self, *, session, email: str):  # type: ignore[no-untyped-def]
        _ = session
        if self._user and self._user.email == email:
            return self._user
        return None


def _run(coro):  # type: ignore[no-untyped-def]
    return asyncio.run(coro)


def test_reset_password_happy_path() -> None:
    session = _FakeSession()
    user = _FakeUser(email="test@example.com", password_hash="old_hash")
    repo = _FakeUserRepository(user=user)
    service = UserService(user_repository=repo)

    _run(service.reset_password(session, email="test@example.com", password="Aa1!aaaa"))

    assert session.committed is True
    assert session.refreshed is True
    assert session.added is True
    assert verify_password(password="Aa1!aaaa", password_hash=user.password_hash)


def test_reset_password_user_not_found() -> None:
    session = _FakeSession()
    repo = _FakeUserRepository(user=None)
    service = UserService(user_repository=repo)

    with pytest.raises(ValidationError):
        _run(service.reset_password(session, email="missing@example.com", password="Aa1!aaaa"))


def test_is_email_registered_true() -> None:
    session = _FakeSession()
    user = _FakeUser(email="test@example.com", password_hash="old_hash")
    repo = _FakeUserRepository(user=user)
    service = UserService(user_repository=repo)

    result = _run(service.is_email_registered(session, email="test@example.com"))

    assert result is True


def test_is_email_registered_false() -> None:
    session = _FakeSession()
    repo = _FakeUserRepository(user=None)
    service = UserService(user_repository=repo)

    result = _run(service.is_email_registered(session, email="missing@example.com"))

    assert result is False
