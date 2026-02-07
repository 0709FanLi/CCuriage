"""Health check endpoints."""

from __future__ import annotations

from fastapi import APIRouter
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import Depends

from api.dependencies import get_db_session

router = APIRouter()


@router.get('/healthz')
async def healthz() -> dict[str, str]:
    """Liveness probe."""

    return {'status': 'ok'}


@router.get('/readyz')
async def readyz(session: AsyncSession = Depends(get_db_session)) -> dict[str, str]:
    """Readiness probe."""

    await session.execute(text('SELECT 1'))
    return {'status': 'ready'}

