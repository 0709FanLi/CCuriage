"""Video download orchestration service."""

from __future__ import annotations

import logging
import os
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from db.repositories.video_download_repository import VideoDownloadRepository
from services.oss_service import OssServiceError, oss_service
from utils.exceptions import NotFoundError, ValidationError

logger = logging.getLogger(__name__)


class VideoDownloadService:
    """Business logic for persisting generated videos."""

    def __init__(self) -> None:
        self._repo = VideoDownloadRepository()

    async def persist_from_source_url(
        self,
        *,
        session: AsyncSession,
        user_id: int,
        topic_title: str | None,
        template_id: str | None,
        template_name: str | None,
        thumbnail_url: str | None,
        script: str | None,
        source_url: str,
        skip_transfer: bool = False,
        metadata: dict[str, Any] | None = None,
    ) -> int:
        """Download source_url, upload to OSS, and create DB record.

        Args:
            session: DB session.
            user_id: User id.
            topic_title: Topic title displayed in history.
            template_id: Template id.
            template_name: Template name.
            thumbnail_url: Thumbnail url for history card.
            source_url: Publicly accessible video URL to transfer.
            metadata: Reserved for future use.

        Returns:
            int: Created record id.

        Raises:
            ValidationError: When url is missing or transfer fails.
        """
        import time
        t0 = time.time()
        logger.info(f"persist_from_source_url START: user_id={user_id}, skip_transfer={skip_transfer}")

        _ = metadata
        if not source_url:
            raise ValidationError('video_url 不能为空')

        if skip_transfer:
            t1 = time.time()
            row = await self._repo.create(
                session=session,
                user_id=user_id,
                topic_title=topic_title,
                template_id=template_id,
                template_name=template_name,
                thumbnail_url=thumbnail_url,
                script=script,
                source_url=source_url,
                oss_object_key='',
                oss_url=source_url,
            )
            t2 = time.time()
            logger.info(f"persist_from_source_url CREATE done: {t2-t1:.3f}s")
            # Create a new record instead of skipping when existing, so that multiple downloads of the same template
            # appear multiple times in the history as separate events, just like the real Medeo videos did!
            await session.commit()
            t3 = time.time()
            logger.info(f"persist_from_source_url COMMIT done: {t3-t2:.3f}s, total: {t3-t0:.3f}s")
            return int(row.id)

        existing = await self._repo.get_by_source_url(
            session=session, user_id=user_id, source_url=source_url
        )
        if existing:
            # We must update the record if it already exists, otherwise the new topic_title/template won't be saved
            existing.topic_title = topic_title
            existing.template_id = template_id
            existing.template_name = template_name
            existing.thumbnail_url = thumbnail_url
            existing.script = script
            await session.commit()
            logger.info(f"persist_from_source_url UPDATE EXISTING done: total {time.time()-t0:.3f}s")
            return int(existing.id)

        ext = os.path.splitext(source_url.split('?', 1)[0])[1] or '.mp4'
        filename = f'video{ext}'

        try:
            t4 = time.time()
            uploaded = await oss_service.upload_from_url_streaming(
                url=source_url,
                filename=filename,
                category='medeo_videos',
                read_timeout_seconds=600.0,
            )
            t5 = time.time()
            logger.info(f"persist_from_source_url OSS UPLOAD done: {t5-t4:.3f}s")
        except (OssServiceError, Exception) as exc:
            logger.exception('Failed to transfer video to OSS')
            raise ValidationError('转存 OSS 失败') from exc

        row = await self._repo.create(
            session=session,
            user_id=user_id,
            topic_title=topic_title,
            template_id=template_id,
            template_name=template_name,
            thumbnail_url=thumbnail_url,
            script=script,
            source_url=source_url,
            oss_object_key=str(uploaded['object_key']),
            oss_url=str(uploaded['url']),
        )
        await session.commit()
        logger.info(f"persist_from_source_url FULL TRANSFER done: total {time.time()-t0:.3f}s")
        return int(row.id)

    async def list_user_videos(
        self, *, session: AsyncSession, user_id: int, limit: int, offset: int
    ):
        """List user video history."""

        return await self._repo.list_by_user(
            session=session, user_id=user_id, limit=limit, offset=offset
        )

    async def get_user_video(
        self, *, session: AsyncSession, user_id: int, record_id: int
    ):
        """Get a single video record."""

        row = await self._repo.get_by_id_and_user(
            session=session, record_id=record_id, user_id=user_id
        )
        if not row:
            raise NotFoundError('未找到记录')
        return row


video_download_service = VideoDownloadService()

