"""Application lifespan management."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """FastAPI lifespan handler.

    Args:
        app: FastAPI application instance.

    Yields:
        None: Controls application startup/shutdown.
    """

    logger.info('Application startup')
    try:
        yield
    finally:
        logger.info('Application shutdown')

