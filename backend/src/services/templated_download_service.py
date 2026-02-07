"""Templated download orchestration service."""

from __future__ import annotations

import logging
import os
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from db.repositories.templated_download_repository import TemplatedDownloadRepository
from services.oss_service import OssServiceError, oss_service
from utils.exceptions import NotFoundError, ValidationError

logger = logging.getLogger(__name__)


class TemplatedDownloadService:
    """Business logic for Templated download events."""

    def __init__(self) -> None:
        self._repo = TemplatedDownloadRepository()

    async def persist_from_webhook(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        template_id: str | None,
        template_name: str | None,
        thumbnail_url: str | None,
        render_id: str | None,
        render_url: str,
        metadata: dict[str, Any] | None = None,
    ) -> int:
        """Download renderUrl, upload to OSS, and create DB record.

        Args:
            session: DB session.
            user_id: User id from webhook metadata.
            template_id: Templated template id.
            template_name: Template name for history display.
            thumbnail_url: Thumbnail url for history card.
            render_id: Render id.
            render_url: CDN URL to download render.
            metadata: Arbitrary metadata (currently unused).

        Returns:
            int: Created record id.
        """

        if not render_url:
            raise ValidationError('renderUrl 不能为空')

        ext = os.path.splitext(render_url.split('?', 1)[0])[1] or '.png'
        filename = f'{render_id or "render"}{ext}'

        try:
            uploaded = await oss_service.upload_from_url(
                url=render_url,
                filename=filename,
                category='templated_renders',
            )
        except (OssServiceError, Exception) as exc:
            logger.exception('Failed to transfer renderUrl to OSS')
            raise ValidationError('转存 OSS 失败') from exc

        row = await self._repo.create(
            session=session,
            user_id=user_id,
            template_id=template_id,
            template_name=template_name,
            thumbnail_url=thumbnail_url,
            render_id=render_id,
            render_url=render_url,
            oss_object_key=str(uploaded['object_key']),
            oss_url=str(uploaded['url']),
        )
        await session.commit()
        return int(row.id)

    async def list_user_images(
        self, *, session: AsyncSession, user_id: int, limit: int, offset: int
    ):
        """List user images."""

        return await self._repo.list_by_user(
            session=session, user_id=user_id, limit=limit, offset=offset
        )

    async def get_user_image(
        self, *, session: AsyncSession, user_id: int, record_id: int
    ):
        """Get a single image record."""

        row = await self._repo.get_by_id_and_user(
            session=session, record_id=record_id, user_id=user_id
        )
        if not row:
            raise NotFoundError('未找到记录')
        return row


templated_download_service = TemplatedDownloadService()

