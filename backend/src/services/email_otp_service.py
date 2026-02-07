"""Email OTP service (generate/store/verify/consume)."""

from __future__ import annotations

import hmac
import logging
import secrets
from datetime import datetime, timedelta
from hashlib import sha256

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from config.settings import get_settings
from db.models.email_verification_code import EmailVerificationCode

logger = logging.getLogger(__name__)

_DEBUG_LAST_CODES: dict[tuple[str, str], str] = {}


class EmailOtpError(Exception):
    """Email OTP error."""


def _hash_code(*, email: str, purpose: str, code: str) -> str:
    settings = get_settings()
    key = (settings.secret_key or settings.jwt_secret).encode('utf-8')
    msg = f'{email}|{purpose}|{code}'.encode('utf-8')
    return hmac.new(key, msg=msg, digestmod=sha256).hexdigest()


class EmailOtpService:
    """Email OTP service."""

    async def create_and_store_code(
        self,
        *,
        session: AsyncSession,
        email: str,
        purpose: str,
        send_ip: str | None,
    ) -> str:
        """Create and store a new OTP code (returns plaintext for email sending).

        Raises:
            EmailOtpError: If rate limited.
        """

        settings = get_settings()
        # MySQL commonly returns naive datetimes; keep everything naive UTC.
        now = datetime.utcnow()

        cooldown_since = now - timedelta(seconds=settings.email_otp_cooldown_seconds)
        recent_stmt = (
            select(EmailVerificationCode)
            .where(EmailVerificationCode.email == email)
            .where(EmailVerificationCode.purpose == purpose)
            .where(EmailVerificationCode.created_at >= cooldown_since)
            .order_by(desc(EmailVerificationCode.created_at))
            .limit(1)
        )
        recent = (await session.execute(recent_stmt)).scalar_one_or_none()
        if recent:
            raise EmailOtpError(
                f'发送过于频繁，请 {settings.email_otp_cooldown_seconds}s 后再试'
            )

        hour_since = now - timedelta(hours=1)
        count_stmt = (
            select(func.count())
            .select_from(EmailVerificationCode)
            .where(EmailVerificationCode.email == email)
            .where(EmailVerificationCode.purpose == purpose)
            .where(EmailVerificationCode.created_at >= hour_since)
        )
        count = int((await session.execute(count_stmt)).scalar() or 0)
        if count >= settings.email_otp_max_per_hour:
            raise EmailOtpError('发送次数过多，请稍后再试')

        code = str(secrets.randbelow(1_000_000)).zfill(6)
        code_hash = _hash_code(email=email, purpose=purpose, code=code)
        expires_at = now + timedelta(minutes=settings.email_otp_expire_minutes)

        record = EmailVerificationCode(
            email=email,
            purpose=purpose,
            code_hash=code_hash,
            expires_at=expires_at,
            used_at=None,
            send_ip=send_ip,
        )
        session.add(record)
        await session.commit()
        await session.refresh(record)

        if settings.env != 'production':
            _DEBUG_LAST_CODES[(email, purpose)] = code

        logger.info(
            'Email OTP created email=%s purpose=%s id=%s expires_at=%s',
            email,
            purpose,
            record.id,
            record.expires_at,
        )
        return code

    async def verify_and_consume(
        self,
        *,
        session: AsyncSession,
        email: str,
        purpose: str,
        code: str,
    ) -> None:
        """Verify code and mark it as used."""

        now = datetime.utcnow()
        code_hash = _hash_code(email=email, purpose=purpose, code=code)

        stmt = (
            select(EmailVerificationCode)
            .where(EmailVerificationCode.email == email)
            .where(EmailVerificationCode.purpose == purpose)
            .where(EmailVerificationCode.code_hash == code_hash)
            .order_by(desc(EmailVerificationCode.created_at))
            .limit(1)
        )
        record = (await session.execute(stmt)).scalar_one_or_none()
        if not record:
            raise EmailOtpError('验证码错误')
        if record.used_at is not None:
            raise EmailOtpError('验证码已使用')
        if record.expires_at < now:
            raise EmailOtpError('验证码已过期')

        record.used_at = now
        session.add(record)
        await session.commit()

    def get_debug_last_code(self, *, email: str, purpose: str) -> str | None:
        """Get last code (dev only, in-memory)."""

        settings = get_settings()
        if settings.env == 'production':
            return None
        return _DEBUG_LAST_CODES.get((email, purpose))


email_otp_service = EmailOtpService()

