"""Application error handlers."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.responses import JSONResponse

from utils.exceptions import (
    AppError,
    AuthenticationError,
    AuthorizationError,
    NotFoundError,
    ValidationError,
)


def register_error_handlers(app: FastAPI) -> None:
    """Register application error handlers.

    Args:
        app: FastAPI application.
    """

    @app.exception_handler(AppError)
    async def handle_app_error(_request, exc: AppError):  # type: ignore[no-untyped-def]
        status_code = 500
        if isinstance(exc, ValidationError):
            status_code = 400
        elif isinstance(exc, AuthenticationError):
            status_code = 401
        elif isinstance(exc, AuthorizationError):
            status_code = 403
        elif isinstance(exc, NotFoundError):
            status_code = 404

        return JSONResponse(status_code=status_code, content={'detail': str(exc)})

