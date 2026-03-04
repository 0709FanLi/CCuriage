"""Application error handlers."""

from __future__ import annotations

import logging
from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from utils.exceptions import (
    AppError,
    AuthenticationError,
    AuthorizationError,
    NotFoundError,
    ServiceUnavailableError,
    UpstreamTimeoutError,
    ValidationError,
)

logger = logging.getLogger(__name__)


def _build_error_body(
    *,
    code: str,
    message: str,
    request_id: str,
    retryable: bool,
) -> dict[str, str | bool]:
    """Build unified error envelope for frontend consumption."""

    return {
        'code': code,
        'message': message,
        # Backward compatibility: old frontend reads `detail`.
        'detail': message,
        'request_id': request_id,
        'retryable': retryable,
    }


def register_error_handlers(app: FastAPI) -> None:
    """Register application error handlers.

    Args:
        app: FastAPI application.
    """

    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        status_code = 500
        code = 'APP_ERROR'
        retryable = False
        if isinstance(exc, ValidationError):
            status_code = 400
            code = 'VALIDATION_ERROR'
        elif isinstance(exc, AuthenticationError):
            status_code = 401
            code = 'AUTHENTICATION_ERROR'
        elif isinstance(exc, AuthorizationError):
            status_code = 403
            code = 'AUTHORIZATION_ERROR'
        elif isinstance(exc, NotFoundError):
            status_code = 404
            code = 'NOT_FOUND'
        elif isinstance(exc, UpstreamTimeoutError):
            status_code = 504
            code = 'UPSTREAM_TIMEOUT'
            retryable = True
        elif isinstance(exc, ServiceUnavailableError):
            status_code = 503
            code = 'SERVICE_UNAVAILABLE'
            retryable = True

        request_id = request.headers.get('X-Request-Id') or str(uuid4())
        message = str(exc) if str(exc).strip() else '请求失败'
        return JSONResponse(
            status_code=status_code,
            content=_build_error_body(
                code=code,
                message=message,
                request_id=request_id,
                retryable=retryable,
            ),
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        request_id = request.headers.get('X-Request-Id') or str(uuid4())
        logger.exception(
            'Unhandled exception request_id=%s path=%s method=%s',
            request_id,
            request.url.path,
            request.method,
        )
        return JSONResponse(
            status_code=500,
            content=_build_error_body(
                code='INTERNAL_ERROR',
                message='系统维护中，请稍后重试',
                request_id=request_id,
                retryable=False,
            ),
        )

