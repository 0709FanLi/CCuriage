"""FastAPI application entrypoint."""

from __future__ import annotations

from typing import Any

from fastapi import FastAPI
from fastapi import Request

from api.routers import router as api_router
from config.settings import get_settings
from core.error_handlers import register_error_handlers
from core.lifespan import lifespan
from core.middleware import add_cors_middleware
from utils.logging import configure_logging


def create_app() -> FastAPI:
    """Create and configure the FastAPI application.

    Returns:
        FastAPI: Configured application instance.
    """

    settings = get_settings()
    configure_logging(log_level=settings.log_level)

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        lifespan=lifespan,
    )

    add_cors_middleware(app=app, settings=settings)
    register_error_handlers(app=app)
    # Expose both root-level routes (for local dev proxy rewrite)
    # and /api-prefixed routes (for external webhooks / reverse proxies).
    app.include_router(api_router)
    app.include_router(api_router, prefix='/api')

    # Compatibility: some webhook providers only accept base URL without path.
    # If they POST to "/", treat it as templated webhook payload.
    @app.post('/')  # type: ignore[misc]
    async def root_webhook_fallback(request: Request) -> dict[str, Any]:
        try:
            payload = await request.json()
        except Exception:
            payload = {}
        try:
            from api.routers.webhooks import templated_webhook

            result = await templated_webhook(payload=payload)
            return result.model_dump()
        except Exception:
            # Always return 200 so provider doesn't retry forever.
            return {'code': 200, 'message': 'success', 'data': {'ok': True}}

    return app


app = create_app()

