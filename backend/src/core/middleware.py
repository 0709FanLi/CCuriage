"""Application middleware configuration."""

from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from config.settings import Settings


def add_cors_middleware(app: FastAPI, settings: Settings) -> None:
    """Add CORS middleware based on settings.

    Args:
        app: FastAPI app.
        settings: Application settings.
    """

    origins = [origin.strip() for origin in settings.allowed_origins.split(',') if origin.strip()]
    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=['*'],
        allow_headers=['*'],
    )

