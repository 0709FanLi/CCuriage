"""Authentication endpoints."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from api.auth_dependencies import get_current_user, get_current_user_readonly
from api.dependencies import get_db_session
from schemas.auth import (
    AuthTokenResponse,
    EmailCodeRequest,
    EmailCodeResponse,
    LoginRequest,
    PasswordResetResponse,
    RegisterRequest,
    ResetPasswordRequest,
)
from schemas.user import UserPublic
from services.email_otp_service import EmailOtpError, email_otp_service
from services.email_service import EmailServiceError, email_service
from services.user_service import UserService
from utils.exceptions import ValidationError

router = APIRouter()
_user_service = UserService()
logger = logging.getLogger(__name__)


@router.get('/me', response_model=UserPublic)
async def me(
    user=Depends(get_current_user_readonly),
) -> UserPublic:  # type: ignore[no-untyped-def]
    """Get current user info (token validation)."""

    return UserPublic(id=user.id, email=user.email, is_admin=user.is_admin)


@router.post('/email/code', response_model=EmailCodeResponse)
async def send_email_code(
    payload: EmailCodeRequest,
    http_request: Request,
    session: AsyncSession = Depends(get_db_session),
) -> EmailCodeResponse:
    """Send email verification code."""

    email = str(payload.email)
    is_registered = await _user_service.is_email_registered(
        session=session, email=email
    )
    if payload.purpose == 'register' and is_registered:
        raise ValidationError('该邮箱已注册')
    if payload.purpose == 'reset_password' and not is_registered:
        raise ValidationError('该邮箱未注册')

    send_ip = http_request.client.host if http_request.client else None
    try:
        code = await email_otp_service.create_and_store_code(
            session=session,
            email=email,
            purpose=payload.purpose,
            send_ip=send_ip,
        )
        try:
            await email_service.send_text_email(
                to_addr=email,
                subject='邮箱验证码',
                body_text=(
                    '您的验证码为：'
                    f'{code}\n\n'
                    '验证码仅用于身份验证，请勿泄露给他人。'
                ),
            )
        except EmailServiceError as exc:
            # In development, allow running without SMTP config.
            if email_otp_service.get_debug_last_code(
                email=email, purpose=payload.purpose
            ) is not None:
                logger.warning('SMTP not configured in dev: %s', exc)
            else:
                raise
    except EmailOtpError as exc:
        raise ValidationError(str(exc)) from exc
    except EmailServiceError as exc:
        raise ValidationError(str(exc)) from exc

    return EmailCodeResponse(message='验证码已发送到邮箱')


@router.get('/email/code/debug')
async def debug_last_email_code(
    email: str,
    purpose: str = 'register',
) -> dict[str, str]:
    """Dev-only: get last generated email code for E2E tests."""

    code = email_otp_service.get_debug_last_code(email=email, purpose=purpose)
    if not code:
        raise ValidationError('未找到验证码（请先发送验证码）')
    return {'code': code}


@router.post('/register', response_model=AuthTokenResponse)
async def register(
    payload: RegisterRequest,
    session: AsyncSession = Depends(get_db_session),
) -> AuthTokenResponse:
    """Register a new user with email verification code."""

    try:
        await email_otp_service.verify_and_consume(
            session=session,
            email=str(payload.email),
            purpose=payload.purpose,
            code=payload.email_code,
        )
    except EmailOtpError as exc:
        raise ValidationError(str(exc)) from exc

    user = await _user_service.register_user(
        session=session,
        email=str(payload.email),
        password=payload.password,
    )
    token, _user = await _user_service.login_user(
        session=session, email=str(payload.email), password=payload.password
    )
    return AuthTokenResponse(
        access_token=token,
        user=UserPublic(id=user.id, email=user.email, is_admin=user.is_admin),
    )


@router.post('/login', response_model=AuthTokenResponse)
async def login(
    payload: LoginRequest,
    session: AsyncSession = Depends(get_db_session),
) -> AuthTokenResponse:
    """Login with email+password."""

    token, user = await _user_service.login_user(
        session=session,
        email=str(payload.email),
        password=payload.password,
    )
    return AuthTokenResponse(
        access_token=token,
        user=UserPublic(id=user.id, email=user.email, is_admin=user.is_admin),
    )


@router.post('/password/reset', response_model=PasswordResetResponse)
async def reset_password(
    payload: ResetPasswordRequest,
    session: AsyncSession = Depends(get_db_session),
) -> PasswordResetResponse:
    """Reset user password with email verification code."""

    try:
        await email_otp_service.verify_and_consume(
            session=session,
            email=str(payload.email),
            purpose=payload.purpose,
            code=payload.email_code,
        )
    except EmailOtpError as exc:
        raise ValidationError(str(exc)) from exc

    await _user_service.reset_password(
        session=session,
        email=str(payload.email),
        password=payload.password,
    )
    logger.info('password reset email=%s', payload.email)
    return PasswordResetResponse(message='密码已重置')

