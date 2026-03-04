"""Medeo integration service.

Encapsulates all outbound Medeo requests (httpx + retries).
"""

from __future__ import annotations

import logging
from typing import Any

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

from config.settings import get_settings

logger = logging.getLogger(__name__)


class MedeoServiceError(RuntimeError):
    """Medeo service error."""


class MedeoService:
    """Medeo service wrapper."""

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=8))
    async def list_recipes(
        self,
        *,
        limit: int = 20,
        order: str = 'desc',
        ending_before: str | None = None,
    ) -> dict[str, Any]:
        """List Medeo recipes.

        Args:
            limit: 1-100.
            order: asc/desc.
            ending_before: Cursor for pagination (from next_cursor).

        Returns:
            dict[str, Any]: Raw Medeo JSON.
        """

        settings = get_settings()
        url = f'{settings.medeo_base_url.rstrip("/")}/api/v2/recipes'
        headers: dict[str, str] = {}
        if settings.medeo_api_key:
            headers['X-API-KEY'] = str(settings.medeo_api_key)

        params: dict[str, str] = {'limit': str(limit), 'order': order}
        if ending_before:
            params['ending_before'] = str(ending_before)
        timeout = httpx.Timeout(connect=10.0, read=30.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.get(url, headers=headers, params=params)
            if resp.status_code >= 400:
                raise MedeoServiceError(f'Medeo recipes failed status={resp.status_code}')
            data = resp.json()
            if not isinstance(data, dict):
                raise MedeoServiceError('Invalid recipes response')
            return data

    def _headers(self) -> dict[str, str]:
        settings = get_settings()
        if not settings.medeo_api_key:
            raise MedeoServiceError('MEDEO_API_KEY 未配置')
        return {'X-API-KEY': str(settings.medeo_api_key)}

    def _base(self) -> str:
        settings = get_settings()
        return settings.medeo_base_url.rstrip('/')

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=8))
    async def create_media_from_url(self, *, url: str) -> dict[str, Any]:
        """Create Medeo media from a public URL."""

        endpoint = f'{self._base()}/api/v2/medias:create_from_url'
        timeout = httpx.Timeout(connect=10.0, read=60.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.post(endpoint, headers=self._headers(), json={'url': url})
            if resp.status_code >= 400:
                raise MedeoServiceError(f'Medeo create_from_url failed status={resp.status_code}')
            data = resp.json()
            if not isinstance(data, dict):
                raise MedeoServiceError('Invalid create_from_url response')
            return data

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=8))
    async def get_create_medias_job(self, *, job_id: str) -> dict[str, Any]:
        """Poll Medeo create medias job."""

        endpoint = f'{self._base()}/api/v2/medias:create_medias_job'
        timeout = httpx.Timeout(connect=10.0, read=30.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.get(
                endpoint,
                headers=self._headers(),
                params={'job_id': job_id},
            )
            if resp.status_code >= 400:
                raise MedeoServiceError(f'Medeo create_medias_job failed status={resp.status_code}')
            data = resp.json()
            if not isinstance(data, dict):
                raise MedeoServiceError('Invalid create_medias_job response')
            return data

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=8))
    async def initiate_video_creation(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Initiate video creation."""

        endpoint = f'{self._base()}/api/v2/create_video_jobs:initiate_video_creation'
        timeout = httpx.Timeout(connect=10.0, read=60.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.post(endpoint, headers=self._headers(), json=payload)
            if resp.status_code >= 400:
                raise MedeoServiceError(
                    f'Medeo initiate_video_creation failed status={resp.status_code}'
                )
            data = resp.json()
            if not isinstance(data, dict):
                raise MedeoServiceError('Invalid initiate response')
            return data

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=8))
    async def get_last_task_status(self, *, chat_session_id: str) -> dict[str, Any]:
        """Get last task status."""

        endpoint = f'{self._base()}/api/v2/chat_sessions/{chat_session_id}/last_task_status'
        timeout = httpx.Timeout(connect=10.0, read=30.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.get(endpoint, headers=self._headers())
            if resp.status_code >= 400:
                raise MedeoServiceError(f'Medeo last_task_status failed status={resp.status_code}')
            data = resp.json()
            if not isinstance(data, dict):
                raise MedeoServiceError('Invalid last_task_status response')
            return data

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=8))
    async def get_chat_session(self, *, chat_session_id: str) -> dict[str, Any]:
        """Get chat session details (debug)."""

        endpoint = f'{self._base()}/api/v2/chat_sessions/{chat_session_id}'
        timeout = httpx.Timeout(connect=10.0, read=30.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.get(endpoint, headers=self._headers())
            if resp.status_code >= 400:
                raise MedeoServiceError(f'Medeo chat_session failed status={resp.status_code}')
            data = resp.json()
            if not isinstance(data, dict):
                raise MedeoServiceError('Invalid chat_session response')
            return data

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=8))
    async def create_render_job(self, *, video_draft_op_record_id: str) -> dict[str, Any]:
        """Create render job."""

        endpoint = f'{self._base()}/api/v2/render_video_jobs'
        timeout = httpx.Timeout(connect=10.0, read=60.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.post(
                endpoint,
                headers=self._headers(),
                json={'video_draft_op_record_id': video_draft_op_record_id},
            )
            if resp.status_code >= 400:
                raise MedeoServiceError(f'Medeo render job create failed status={resp.status_code}')
            data = resp.json()
            if not isinstance(data, dict):
                raise MedeoServiceError('Invalid render job create response')
            return data

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=1, max=8))
    async def get_render_job(self, *, video_draft_op_record_id: str) -> dict[str, Any]:
        """Query render job."""

        endpoint = f'{self._base()}/api/v2/render_video_jobs'
        timeout = httpx.Timeout(connect=10.0, read=30.0, write=10.0, pool=10.0)
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.get(
                endpoint,
                headers=self._headers(),
                params={'video_draft_op_record_id': video_draft_op_record_id},
            )
            if resp.status_code >= 400:
                raise MedeoServiceError(f'Medeo render job query failed status={resp.status_code}')
            data = resp.json()
            if not isinstance(data, dict):
                raise MedeoServiceError('Invalid render job query response')
            return data


medeo_service = MedeoService()

