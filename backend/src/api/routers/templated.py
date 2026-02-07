"""Templated proxy endpoints."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Query

from schemas.templated import TemplatedEnvelope, TemplatedTemplateListResponse
from services.templated_service import TemplatedServiceError, templated_service
from utils.exceptions import ValidationError

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get('/templates', response_model=TemplatedEnvelope)
async def list_templates(
    page: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    query: str | None = None,
) -> TemplatedEnvelope:
    """List Templated templates (server-side proxy)."""

    try:
        raw = await templated_service.list_templates(page=page, limit=limit, query=query)
    except TemplatedServiceError as exc:
        raise ValidationError(str(exc)) from exc

    items = []
    for t in raw:
        template_id = t.get('id')
        name = t.get('name')
        if not isinstance(template_id, str) or not isinstance(name, str):
            continue
        items.append(
            {
                'id': template_id,
                'name': name,
                'width': t.get('width'),
                'height': t.get('height'),
                # Templated API uses `thumbnail` (string URL). Some docs mention
                # `thumbnailUrl`, so we support both for compatibility.
                'thumbnailUrl': (
                    t.get('thumbnailUrl')
                    or t.get('thumbnail_url')
                    or t.get('thumbnail')
                ),
            }
        )

    return TemplatedEnvelope(
        code=200,
        message='success',
        data=TemplatedTemplateListResponse(items=items).model_dump(by_alias=True),
    )


@router.get('/templates/gallery', response_model=TemplatedEnvelope)
async def list_gallery_templates() -> TemplatedEnvelope:
    """List templates from Templated gallery."""

    try:
        raw = await templated_service.list_gallery_templates()
    except TemplatedServiceError as exc:
        raise ValidationError(str(exc)) from exc

    items = []
    for t in raw:
        template_id = t.get('id')
        name = t.get('name')
        if not isinstance(template_id, str) or not isinstance(name, str):
            continue
        items.append(
            {
                'id': template_id,
                'name': name,
                'width': t.get('width'),
                'height': t.get('height'),
                'thumbnailUrl': (
                    t.get('thumbnailUrl')
                    or t.get('thumbnail_url')
                    or t.get('thumbnail')
                ),
            }
        )

    return TemplatedEnvelope(
        code=200,
        message='success',
        data=TemplatedTemplateListResponse(items=items).model_dump(by_alias=True),
    )

