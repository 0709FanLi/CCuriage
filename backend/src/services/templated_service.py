"""Templated API integration service."""

from __future__ import annotations

import logging
from typing import Any

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

from config.settings import get_settings

logger = logging.getLogger(__name__)


class TemplatedServiceError(RuntimeError):
    """Raised when Templated requests fail."""


class TemplatedService:
    """Encapsulates all outbound calls to Templated."""

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=8))
    async def list_templates(
        self,
        *,
        page: int = 0,
        limit: int = 50,
        query: str | None = None,
    ) -> list[dict[str, Any]]:
        """List templates from Templated.

        Args:
            page: Page index (0-based).
            limit: Page size.
            query: Optional name search.

        Returns:
            list[dict[str, Any]]: Template objects.
        """

        settings = get_settings()
        if not settings.templated_api_key:
            raise TemplatedServiceError('TEMPLATE_API_KEY 未配置')

        url = f'{settings.templated_base_url.rstrip("/")}/v1/templates'
        headers = {'Authorization': f'Bearer {settings.templated_api_key}'}
        params: dict[str, str] = {'page': str(page), 'limit': str(limit)}
        if query:
            params['query'] = query

        timeout = httpx.Timeout(connect=10.0, read=30.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.get(url, headers=headers, params=params)
            if resp.status_code >= 400:
                raise TemplatedServiceError(
                    f'Templated templates failed status={resp.status_code}'
                )
            data = resp.json()
            if not isinstance(data, list):
                raise TemplatedServiceError('Invalid templates response')
            return [x for x in data if isinstance(x, dict)]

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=8))
    async def list_gallery_templates(self) -> list[dict[str, Any]]:
        """List templates from Templated gallery."""

        settings = get_settings()
        if not settings.templated_api_key:
            raise TemplatedServiceError('TEMPLATE_API_KEY 未配置')

        url = f'{settings.templated_base_url.rstrip("/")}/v1/templates/gallery'
        headers = {'Authorization': f'Bearer {settings.templated_api_key}'}

        timeout = httpx.Timeout(connect=10.0, read=30.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.get(url, headers=headers)
            if resp.status_code >= 400:
                raise TemplatedServiceError(
                    f'Templated gallery failed status={resp.status_code}'
                )
            data = resp.json()
            if not isinstance(data, list):
                raise TemplatedServiceError('Invalid gallery response')
            return [x for x in data if isinstance(x, dict)]


templated_service = TemplatedService()

