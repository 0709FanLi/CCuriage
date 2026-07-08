"""File upload endpoints (OSS-backed)."""

from __future__ import annotations

import logging
from typing import Any
import httpx
from urllib.parse import quote, urlparse

from fastapi import APIRouter, Depends, File, UploadFile, Query, HTTPException
from fastapi.responses import StreamingResponse

from api.auth_dependencies import get_current_user
from db.models.user import User
from services.oss_service import OssServiceError, oss_service
from utils.exceptions import ValidationError

router = APIRouter()
logger = logging.getLogger(__name__)

_ALLOWED_PREFIXES = ('image/', 'video/')
_ALLOWED_PROXY_DOMAINS = (
    'aliyuncs.com',
    'volcengineapi.com',
    'medeo.app',
    'oss-cn-shanghai.aliyuncs.com',
)

@router.get('/proxy')
async def proxy_file(
    url: str = Query(..., description='The URL to proxy'),
    download: bool = Query(False, description='Whether to force download'),
    filename: str | None = Query(None, description='Custom filename for download'),
) -> StreamingResponse:
    """Proxy a file from a URL to avoid CORS issues and force download.
    Public endpoint, but restricted to known CDN domains to prevent SSRF.
    """
    
    parsed = urlparse(url)
    domain = parsed.hostname or ''
    if not any(domain.endswith(d) for d in _ALLOWED_PROXY_DOMAINS):
        raise HTTPException(status_code=403, detail='Domain not allowed for proxy')

    async def _stream_file():
        async with httpx.AsyncClient(follow_redirects=True) as client:
            async with client.stream('GET', url) as response:
                response.raise_for_status()
                async for chunk in response.aiter_bytes():
                    yield chunk

    headers = {}
    if download:
        if filename:
            dl_filename = filename
            url_ext = url.split('/')[-1].split('?')[0].rsplit('.', 1)
            if len(url_ext) == 2 and not dl_filename.endswith(f'.{url_ext[1]}'):
                dl_filename = f'{dl_filename}.{url_ext[1]}'
        else:
            dl_filename = url.split('/')[-1].split('?')[0] or 'downloaded_file'
        encoded_filename = quote(dl_filename)
        headers['Content-Disposition'] = f"attachment; filename*=utf-8''{encoded_filename}"

    return StreamingResponse(_stream_file(), headers=headers)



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

