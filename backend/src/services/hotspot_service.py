"""Hotspot integration service (Coze workflow).

This is a lightweight implementation to fetch 'daily hotspots' for the frontend.
Only titles are returned for now.
"""

from __future__ import annotations

import json
import logging
import re
import time

import httpx

from config.settings import get_settings

logger = logging.getLogger(__name__)


class HotspotServiceError(RuntimeError):
    """Hotspot service error."""


def _extract_json_block(text: str) -> str | None:
    match = re.search(r'```json\s*([\s\S]*?)\s*```', text, re.IGNORECASE)
    if match:
        return match.group(1).strip()
    return None


def _extract_first_json_object(text: str, start_at: int = 0) -> str | None:
    """Extract first complete JSON object string starting at/after start_at.

    Uses brace matching and handles JSON strings/escapes.
    """

    start = text.find('{', start_at)
    if start < 0:
        return None

    depth = 0
    in_string = False
    escape = False
    for i in range(start, len(text)):
        ch = text[i]
        if in_string:
            if escape:
                escape = False
                continue
            if ch == '\\':
                escape = True
                continue
            if ch == '"':
                in_string = False
                continue
            continue

        if ch == '"' and (i == start or text[i - 1] != '\\'):
            in_string = True
            continue
        if ch == '{':
            depth += 1
            continue
        if ch == '}':
            depth -= 1
            if depth == 0:
                return text[start : i + 1]
            continue

    return None


async def fetch_hotspots_titles() -> tuple[str, list[str]]:
    """Fetch today's hotspots via Coze workflow stream.

    Returns:
        tuple[str, list[str]]: (daily_summary, titles)
    """

    settings = get_settings()
    if not settings.coze_api_key or not settings.coze_workflow_id:
        logger.info('Coze hotspots not configured; returning empty list')
        return '', []

    url = f'{settings.coze_base_url.rstrip("/")}/v1/workflow/stream_run'
    headers = {
        'Authorization': f'Bearer {settings.coze_api_key}',
        'Content-Type': 'application/json',
    }
    hotspot_limit = int(getattr(settings, 'coze_hotspot_limit', 10) or 10)
    body = {
        'workflow_id': settings.coze_workflow_id,
        'parameters': {'limit': hotspot_limit},
    }

    # This function may be used in background refresh; allow slower workflows.
    content_acc = ''
    start = time.monotonic()
    max_seconds = 180.0

    timeout = httpx.Timeout(connect=10.0, read=300.0, write=30.0, pool=10.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream('POST', url, headers=headers, json=body) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if time.monotonic() - start > max_seconds:
                    raise HotspotServiceError('Hotspots fetch timeout')
                if not line.startswith('data:'):
                    continue
                data_str = line[5:].strip()
                if not data_str or data_str in ('{}', '[DONE]'):
                    continue
                try:
                    evt = json.loads(data_str)
                except json.JSONDecodeError:
                    continue
                chunk = evt.get('content') or ''
                if chunk:
                    content_acc += str(chunk)

                # 尽早解析：优先从 markdown 中提取 ```json {...} （不强依赖结尾 ```）
                lower = content_acc.lower()
                marker = '```json'
                marker_idx = lower.find(marker)
                json_obj_str: str | None = None
                if marker_idx >= 0:
                    json_obj_str = _extract_first_json_object(content_acc, start_at=marker_idx)

                # 兼容：Coze 有时会返回形如 {"data":"...```json{...}"} 的 JSON 字符串碎片
                if not json_obj_str:
                    trimmed = content_acc.strip()
                    while trimmed.startswith('{}'):
                        trimmed = trimmed[2:].lstrip()
                    if trimmed.startswith('{') and '"data"' in trimmed:
                        try:
                            wrapper = json.loads(trimmed)
                            if isinstance(wrapper, dict) and isinstance(wrapper.get('data'), str):
                                data_text = wrapper.get('data') or ''
                                mi = data_text.lower().find(marker)
                                if mi >= 0:
                                    json_obj_str = _extract_first_json_object(data_text, start_at=mi)
                        except json.JSONDecodeError:
                            pass

                if not json_obj_str:
                    continue

                try:
                    raw = json_obj_str
                    # 兼容：json 对象被包在 JSON 字符串里（\" / \\n 等转义）
                    if '\\"' in raw or '\\n' in raw:
                        raw = (
                            raw.replace('\\\\', '\\')
                            .replace('\\n', '\n')
                            .replace('\\"', '"')
                        )
                    data = json.loads(raw)
                except json.JSONDecodeError:
                    continue

                daily_summary = str(data.get('daily_summary') or data.get('summary') or '')
                hotspots = data.get('hotspots') or data.get('items') or []
                titles: list[str] = []
                if isinstance(hotspots, list):
                    for item in hotspots:
                        if isinstance(item, dict):
                            title = item.get('title')
                            if isinstance(title, str) and title.strip():
                                titles.append(title.strip())
                        elif isinstance(item, str) and item.strip():
                            titles.append(item.strip())
                if hotspot_limit > 0:
                    titles = titles[:hotspot_limit]
                return daily_summary, titles

    snippet = content_acc.strip()[:200].replace('\n', ' ')
    logger.warning('No JSON block in Coze response snippet=%s', snippet)
    raise HotspotServiceError('No JSON block in Coze response')

