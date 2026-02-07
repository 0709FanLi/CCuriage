"""Volcengine veImageX video audit service."""

from __future__ import annotations

import json
import logging
import time
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlparse

import httpx

from config.settings import get_settings
from schemas.volc_audit import VideoAuditStatusResponse
from utils.exceptions import AppError, ValidationError
from utils.volc_signature import maybe_base64_decode, sign_volc_request

logger = logging.getLogger(__name__)


class VolcAuditServiceError(AppError):
    """Raised when volc audit integration fails."""


@dataclass(frozen=True)
class _AuditRecord:
    task_id: str
    video_url: str
    created_at: float
    status: str  # pending/success/fail
    compliant: bool | None
    involve_dimension: list[str]
    raw: dict[str, Any] | None


class _InMemoryAuditStore:
    def __init__(self) -> None:
        self._items: dict[str, _AuditRecord] = {}

    def upsert(self, record: _AuditRecord) -> None:
        self._items[record.task_id] = record

    def get(self, task_id: str) -> _AuditRecord | None:
        return self._items.get(task_id)

    def prune(self, *, max_age_seconds: int = 24 * 3600) -> None:
        now = time.time()
        keys = [k for k, v in self._items.items() if now - v.created_at > max_age_seconds]
        for k in keys:
            self._items.pop(k, None)


_store = _InMemoryAuditStore()


def _parse_check_url(check_url: str) -> tuple[str, str]:
    """Return (host, path) from full check url."""

    u = urlparse(check_url)
    if not u.scheme or not u.netloc:
        raise ValidationError('VOLC_CHECK_URL 配置不正确')
    path = u.path or '/'
    if not path.startswith('/'):
        path = '/' + path
    return u.netloc, path


def _is_compliant(callback_payload: dict[str, Any]) -> bool | None:
    status = str(callback_payload.get('Status') or '').strip()
    if status not in {'Success', 'Fail'}:
        return None
    if status == 'Fail':
        return False

    video_type = str(callback_payload.get('AuditVideoType') or '').strip()
    audio_type = str(callback_payload.get('AuditAudioType') or '').strip()
    video_suggestion = str(callback_payload.get('AuditVideoSuggestion') or '').strip()
    audio_suggestion = str(callback_payload.get('AuditAudioSuggestion') or '').strip()

    # Treat any non-normal or nopass/recheck as non-compliant.
    if video_type and video_type != 'normal':
        return False
    if audio_type and audio_type != 'normal':
        return False
    if video_suggestion in {'nopass', 'recheck'}:
        return False
    if audio_suggestion in {'nopass', 'recheck'}:
        return False
    return True


class VolcAuditService:
    """Service that creates audit tasks and stores callback results."""

    async def create_video_audit_task(self, *, video_url: str) -> str:
        settings = get_settings()

        ak = getattr(settings, 'volc_access_key_id', None) or getattr(settings, 'volc_access_key', None)
        sk_raw = (
            getattr(settings, 'volc_secret_access_key', None)
            or getattr(settings, 'volc_secret_access_key_id', None)
            or getattr(settings, 'volc_secret_key', None)
        )
        service_id = getattr(settings, 'volc_service_id', None)
        check_url = getattr(settings, 'volc_check_url', None)
        sign_region = getattr(settings, 'volc_sign_region', 'cn-north-1')
        sign_service = getattr(settings, 'volc_sign_service', 'imagex')
        callback_url = getattr(settings, 'volc_callback_url', None)
        callback_prod_url = getattr(settings, 'volc_callback_prod_url', None)
        if getattr(settings, 'env', 'development') == 'production' and callback_prod_url:
            callback_url = callback_prod_url
        logger.info(
            'Volc audit callback url selected: env=%s callback_url=%s',
            getattr(settings, 'env', 'development'),
            callback_url,
        )

        if not ak:
            raise ValidationError('未配置 VOLC_ACCESS_KEY_ID')
        if not sk_raw:
            raise ValidationError('未配置 VOLC_SECRET_ACCESS_KEY/VOLC_SECRET_KEY')
        if not service_id:
            raise ValidationError('未配置 VOLC_SERVICE_ID')
        if not check_url:
            raise ValidationError('未配置 VOLC_CHECK_URL')

        sk_raw_str = str(sk_raw).strip()
        sk_decoded = maybe_base64_decode(sk_raw_str)
        host, path = _parse_check_url(str(check_url))

        # Required: include video_ad_law
        audit_dimensions = ['video_ad_law']

        body_obj: dict[str, Any] = {
            'ServiceId': str(service_id),
            'TaskType': 'audit_video',
            'Type': 'Url',
            'AuditAbility': 1,
            'AuditDimensions': audit_dimensions,
            'Region': 'cn',
            'Interval': 2,
            'ImageInfos': [{'ImageUri': video_url, 'DataId': video_url}],
            'EnableCallback': True,
            'CallbackDimensions': audit_dimensions,
            'CallbackImageTypes': ['normal', 'problem', 'frozen', 'fail'],
        }
        if callback_url:
            body_obj['CallbackUrl'] = str(callback_url)

        body = json.dumps(body_obj, ensure_ascii=False, separators=(',', ':'))

        query = {'Action': 'CreateVideoAuditTask', 'Version': '2023-05-01'}
        url = f'https://{host}{path}'
        logger.info('Creating volc video audit task: host=%s service_id=%s', host, service_id)
        secret_candidates = []
        for cand in [sk_decoded, sk_raw_str]:
            if cand and cand not in secret_candidates:
                secret_candidates.append(cand)

        last_error_text = ''
        data: dict[str, Any] | None = None
        async with httpx.AsyncClient(timeout=httpx.Timeout(10.0, read=20.0)) as client:
            for idx, secret in enumerate(secret_candidates):
                headers = sign_volc_request(
                    method='POST',
                    host=host,
                    path=path,
                    query=query,
                    body=body,
                    content_type='application/json',
                    access_key_id=str(ak),
                    secret_access_key=secret,
                    region=str(sign_region),
                    service=str(sign_service),
                )
                resp = await client.post(
                    url,
                    headers=headers,
                    params=query,
                    content=body.encode('utf-8'),
                )
                if resp.status_code < 400:
                    data = resp.json()
                    break

                last_error_text = resp.text[:500]
                # Retry with the next secret candidate on signature mismatch only.
                if resp.status_code == 401:
                    try:
                        payload = resp.json()
                        code = (
                            (
                                (payload or {}).get('ResponseMetadata', {}) or {}
                            ).get('Error', {}) or {}
                        ).get('Code')
                        if code == 'SignatureDoesNotMatch' and idx + 1 < len(secret_candidates):
                            logger.warning(
                                'VOLC signature mismatch, retrying with alternate secret candidate'
                            )
                            continue
                    except Exception:
                        pass
                # Map common business-side errors to user-friendly messages.
                try:
                    payload = resp.json()
                    err = (
                        ((payload or {}).get('ResponseMetadata', {}) or {}).get('Error', {}) or {}
                    )
                    code = str(err.get('Code') or '')
                    msg = str(err.get('Message') or '')
                    if code == 'NotFound.AccountRecord':
                        raise ValidationError(
                            '火山引擎 veImageX 未开通“附加组件/智能处理/智能审核”（Accessory components are not opened）。'
                            '请在 veImageX 控制台开通并完成计费配置后再试。'
                        )
                    if code:
                        raise VolcAuditServiceError(
                            f'VOLC CreateVideoAuditTask 失败 code={code} message={msg}'
                        )
                except ValidationError:
                    raise
                except Exception:
                    pass
                raise VolcAuditServiceError(
                    f'VOLC CreateVideoAuditTask 失败 status={resp.status_code} body={last_error_text}'
                )

        if not isinstance(data, dict):
            raise VolcAuditServiceError(
                f'VOLC CreateVideoAuditTask 失败 body={last_error_text or "unknown"}'
            )

        task_id = (
            (data or {}).get('Result', {}) or {}
        ).get('TaskId')
        if not isinstance(task_id, str) or not task_id.strip():
            raise VolcAuditServiceError('VOLC 返回缺少 TaskId')

        _store.prune()
        _store.upsert(
            _AuditRecord(
                task_id=task_id,
                video_url=video_url,
                created_at=time.time(),
                status='pending',
                compliant=None,
                involve_dimension=[],
                raw=None,
            )
        )
        return task_id

    def update_from_callback(self, *, payload: dict[str, Any]) -> None:
        task_id = str(payload.get('TaskId') or '').strip()
        if not task_id:
            logger.warning('Volc audit callback ignored: missing TaskId')
            return

        existing = _store.get(task_id)
        compliant = _is_compliant(payload)
        status = 'success' if str(payload.get('Status') or '') == 'Success' else 'fail'

        involve_dimension = payload.get('InvolveDimension')
        if not isinstance(involve_dimension, list):
            involve_dimension_list: list[str] = []
        else:
            involve_dimension_list = [str(x) for x in involve_dimension if str(x).strip()]

        # Keep created_at to support age_seconds; keep video_url if we have it.
        created_at = existing.created_at if existing else time.time()
        video_url = ''
        if existing and existing.video_url:
            video_url = existing.video_url
        else:
            # Try best-effort inference from payload.
            video_url = str(payload.get('DataId') or payload.get('ImageUri') or '').strip()

        _store.prune()
        _store.upsert(
            _AuditRecord(
                task_id=task_id,
                video_url=video_url,
                created_at=created_at,
                status=status,
                compliant=compliant,
                involve_dimension=involve_dimension_list,
                raw=payload,
            )
        )
        logger.info(
            'Volc audit callback stored: task_id=%s status=%s compliant=%s',
            task_id,
            status,
            compliant,
        )

    def get_record(self, *, task_id: str) -> _AuditRecord | None:
        """Get raw record (internal use)."""

        return _store.get(task_id)

    def get_status(self, *, task_id: str) -> VideoAuditStatusResponse:
        rec = _store.get(task_id)
        if not rec:
            return VideoAuditStatusResponse(
                task_id=task_id,
                status='pending',
                compliant=None,
                involve_dimension=[],
                raw=None,
                age_seconds=None,
            )
        age_seconds = max(0, int(time.time() - rec.created_at))
        return VideoAuditStatusResponse(
            task_id=rec.task_id,
            status=rec.status,
            compliant=rec.compliant,
            involve_dimension=rec.involve_dimension,
            raw=rec.raw,
            age_seconds=age_seconds,
        )


volc_audit_service = VolcAuditService()

