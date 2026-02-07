"""OSS service for uploading files and transferring from URL.

This service is primarily used to persist webhook-delivered assets
(e.g., Templated renderUrl) into a durable storage (Aliyun OSS).
"""

from __future__ import annotations

import logging
import mimetypes
import os
import tempfile
import uuid
from datetime import datetime
from urllib.parse import quote

import anyio
import httpx
import oss2

from config.settings import get_settings

logger = logging.getLogger(__name__)


class OssServiceError(RuntimeError):
    """Raised when OSS operations fail."""


class OssService:
    """Aliyun OSS wrapper."""

    def __init__(self) -> None:
        settings = get_settings()
        self._access_key_id = settings.oss_access_key_id or ''
        self._access_key_secret = settings.oss_access_key_secret or ''
        self._endpoint = settings.oss_endpoint
        self._bucket_name = settings.oss_bucket_name or ''
        self._public_read = bool(settings.oss_public_read)
        self._url_expire_seconds = int(settings.oss_url_expire_seconds)

        self._is_configured = bool(
            self._access_key_id and self._access_key_secret and self._bucket_name
        )
        self._bucket: oss2.Bucket | None = None
        if self._is_configured:
            auth = oss2.Auth(self._access_key_id, self._access_key_secret)
            self._bucket = oss2.Bucket(auth, self._endpoint, self._bucket_name)

    def _ensure_configured(self) -> None:
        if not self._is_configured or not self._bucket:
            raise OssServiceError('OSS 未配置：请检查环境变量 OSS_* 或 ALIYUN_OSS_*')

    def _generate_object_key(self, *, category: str, filename: str) -> str:
        unique_id = uuid.uuid4().hex[:10]
        name, ext = os.path.splitext(filename)
        safe_name = name[:80] if name else 'file'
        date_path = datetime.now().strftime('%Y/%m/%d')
        return f'{category}/{date_path}/{unique_id}_{safe_name}{ext}'

    def _public_url(self, object_key: str) -> str:
        endpoint_host = self._endpoint.replace('https://', '').replace('http://', '')
        return f'https://{self._bucket_name}.{endpoint_host}/{quote(object_key)}'

    def upload_bytes(
        self,
        *,
        content: bytes,
        filename: str,
        category: str,
        content_type: str | None = None,
    ) -> dict[str, str | int]:
        """Upload raw bytes to OSS.

        Args:
            content: File content bytes.
            filename: Original filename.
            category: Folder prefix/category.
            content_type: Optional content type.

        Returns:
            dict: {object_key, url, size}
        """

        self._ensure_configured()
        assert self._bucket is not None  # for type checker

        object_key = self._generate_object_key(category=category, filename=filename)
        headers: dict[str, str] = {}
        if content_type:
            headers['Content-Type'] = content_type

        result = self._bucket.put_object(object_key, content, headers=headers)
        if result.status >= 400:
            raise OssServiceError(f'OSS upload failed status={result.status}')

        url = (
            self._public_url(object_key)
            if self._public_read
            else self._bucket.sign_url('GET', object_key, self._url_expire_seconds)
        )
        return {'object_key': object_key, 'url': url, 'size': len(content)}

    async def upload_from_url(
        self,
        *,
        url: str,
        filename: str | None = None,
        category: str = 'templated_renders',
    ) -> dict[str, str | int]:
        """Download file from URL then upload to OSS.

        Args:
            url: Source URL.
            filename: Optional filename; inferred from URL if not provided.
            category: OSS category/prefix.

        Returns:
            dict: {object_key, url, size}
        """

        inferred = os.path.basename(url.split('?', 1)[0]) or 'render.png'
        final_name = filename or inferred
        content_type = mimetypes.guess_type(final_name)[0]

        timeout = httpx.Timeout(connect=10.0, read=60.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            ct = resp.headers.get('content-type') or content_type
            return self.upload_bytes(
                content=bytes(resp.content),
                filename=final_name,
                category=category,
                content_type=ct,
            )

    async def upload_from_url_streaming(
        self,
        *,
        url: str,
        filename: str | None = None,
        category: str = 'medeo_videos',
        read_timeout_seconds: float = 600.0,
    ) -> dict[str, str | int]:
        """Stream-download file from URL then upload to OSS.

        This method avoids loading the entire file into memory.

        Args:
            url: Source URL.
            filename: Optional filename; inferred from URL if not provided.
            category: OSS category/prefix.
            read_timeout_seconds: HTTP read timeout for large files.

        Returns:
            dict: {object_key, url, size}
        """

        self._ensure_configured()
        assert self._bucket is not None  # for type checker

        inferred = os.path.basename(url.split('?', 1)[0]) or 'video.mp4'
        final_name = filename or inferred
        content_type = mimetypes.guess_type(final_name)[0]

        timeout = httpx.Timeout(
            connect=10.0,
            read=float(read_timeout_seconds),
            write=10.0,
            pool=10.0,
        )

        tmp_path: str | None = None
        try:
            with tempfile.NamedTemporaryFile(prefix='oss_', suffix='.tmp', delete=False) as fp:
                tmp_path = fp.name

            async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
                async with client.stream('GET', url) as resp:
                    resp.raise_for_status()
                    ct = resp.headers.get('content-type') or content_type
                    headers: dict[str, str] = {}
                    if ct:
                        headers['Content-Type'] = ct

                    with open(tmp_path, 'wb') as out_fp:
                        async for chunk in resp.aiter_bytes():
                            out_fp.write(chunk)

            object_key = self._generate_object_key(category=category, filename=final_name)

            def _put() -> None:
                result = self._bucket.put_object_from_file(object_key, tmp_path, headers=headers)
                if result.status >= 400:
                    raise OssServiceError(f'OSS upload failed status={result.status}')

            await anyio.to_thread.run_sync(_put)

            size = int(os.path.getsize(tmp_path))
            url_out = (
                self._public_url(object_key)
                if self._public_read
                else self._bucket.sign_url('GET', object_key, self._url_expire_seconds)
            )
            return {'object_key': object_key, 'url': url_out, 'size': size}
        finally:
            if tmp_path:
                try:
                    os.unlink(tmp_path)
                except Exception:
                    logger.warning('Failed to delete temp file: %s', tmp_path)


oss_service = OssService()

