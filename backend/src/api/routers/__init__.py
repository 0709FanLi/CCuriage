"""API routers."""

from __future__ import annotations

from fastapi import APIRouter

from api.routers.auth import router as auth_router
from api.routers.business import router as business_router
from api.routers.audit import router as audit_router
from api.routers.health import router as health_router
from api.routers.hotspots import router as hotspots_router
from api.routers.history import router as history_router
from api.routers.files import router as files_router
from api.routers.medeo import router as medeo_router
from api.routers.scripts import router as scripts_router
from api.routers.templated import router as templated_router
from api.routers.topics import router as topics_router
from api.routers.users import router as users_router
from api.routers.vl import router as vl_router
from api.routers.webhooks import router as webhooks_router

router = APIRouter()
router.include_router(health_router, tags=['health'])
router.include_router(auth_router, prefix='/auth', tags=['auth'])
router.include_router(users_router, prefix='/users', tags=['users'])
router.include_router(business_router, prefix='/business', tags=['business'])
router.include_router(audit_router, prefix='/audit', tags=['audit'])
router.include_router(topics_router, prefix='/topics', tags=['topics'])
router.include_router(hotspots_router, prefix='/hotspots', tags=['hotspots'])
router.include_router(medeo_router, prefix='/medeo', tags=['medeo'])
router.include_router(scripts_router, prefix='/scripts', tags=['scripts'])
router.include_router(files_router, prefix='/files', tags=['files'])
router.include_router(templated_router, prefix='/templated', tags=['templated'])
router.include_router(history_router, prefix='/history', tags=['history'])
router.include_router(vl_router, prefix='/vl', tags=['vl'])
router.include_router(webhooks_router, prefix='/webhooks', tags=['webhooks'])

