"""File upload endpoints (OSS-backed)."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import APIRouter, Depends, File, UploadFile

from api.auth_dependencies import get_current_user
from db.models.user import User
from services.oss_service import OssServiceError, oss_service
from utils.exceptions import ValidationError

router = APIRouter()
logger = logging.getLogger(__name__)

_ALLOWED_PREFIXES = ('image/', 'video/')


@router.post('/upload-assets')
async def upload_assets(
    files: list[UploadFile] = File(...),
    _user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """Upload assets to OSS and return public URLs.

    This is mainly used for Medeo reference assets.
    """

    if not files:
        raise ValidationError('请选择文件')
    if len(files) > 5:
        raise ValidationError('最多上传 5 个文件')

    uploaded = []
    for f in files:
        content_type = f.content_type or ''
        if content_type and not content_type.startswith(_ALLOWED_PREFIXES):
            raise ValidationError(f'不支持的文件类型：{content_type}')
        data = await f.read()
        if not data:
            continue
        try:
            out = oss_service.upload_bytes(
                content=data,
                filename=f.filename or 'asset',
                category='medeo_assets',
                content_type=content_type or None,
            )
        except OssServiceError as exc:
            logger.exception('OSS upload failed')
            raise ValidationError('上传失败') from exc

        uploaded.append(
            {
                'filename': f.filename,
                'url': out['url'],
                'size': out['size'],
                'content_type': content_type,
            }
        )

    return {'code': 200, 'message': 'success', 'data': {'files': uploaded, 'count': len(uploaded)}}

