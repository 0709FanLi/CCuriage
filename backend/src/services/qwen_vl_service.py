"""Qwen-VL service (DashScope OpenAI compatible mode).

Implements video understanding via `qwen3-vl-plus` using `video_url`.
"""

from __future__ import annotations

import json
import logging
import re
from typing import Any

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

from config.settings import get_settings
from schemas.vl import AnalyzeVideoResponse
from utils.exceptions import AppError

logger = logging.getLogger(__name__)


class QwenVLServiceError(AppError):
    """Raised when Qwen-VL call fails."""


def _extract_openai_text(payload: dict[str, Any]) -> str:
    choices = payload.get('choices')
    if not isinstance(choices, list) or not choices:
        raise QwenVLServiceError('Qwen-VL 返回结构异常：缺少 choices')
    msg = choices[0].get('message') if isinstance(choices[0], dict) else None
    if not isinstance(msg, dict):
        raise QwenVLServiceError('Qwen-VL 返回结构异常：缺少 message')
    content = msg.get('content')
    if isinstance(content, str) and content.strip():
        return content.strip()
    raise QwenVLServiceError('Qwen-VL 返回结构异常：缺少 content')


def _strip_code_fences(text: str) -> str:
    stripped = text.strip()
    stripped = re.sub(r'^```(?:json)?\s*', '', stripped, flags=re.IGNORECASE)
    stripped = re.sub(r'\s*```$', '', stripped)
    return stripped.strip()


def _best_effort_parse_json(text: str) -> dict[str, Any] | None:
    raw = _strip_code_fences(text)
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else None
    except Exception:
        pass

    # Try extracting the first JSON object block.
    m = re.search(r'\{[\s\S]*\}', raw)
    if not m:
        return None
    try:
        data = json.loads(m.group(0))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


class QwenVLService:
    """DashScope Qwen-VL service wrapper."""

    @retry(stop=stop_after_attempt(2), wait=wait_exponential(min=1, max=8))
    async def _call_chat_completions(
        self,
        *,
        base_url: str,
        api_key: str,
        payload: dict[str, Any],
        timeout_seconds: int,
    ) -> dict[str, Any]:
        timeout = httpx.Timeout(
            connect=10.0,
            read=float(timeout_seconds),
            write=10.0,
            pool=10.0,
        )
        async with httpx.AsyncClient(timeout=timeout, trust_env=False) as client:
            resp = await client.post(
                f'{base_url.rstrip("/")}/chat/completions',
                headers={'Authorization': f'Bearer {api_key}', 'Content-Type': 'application/json'},
                json=payload,
            )
            if resp.status_code >= 400:
                raise QwenVLServiceError(
                    f'Qwen-VL 调用失败 status={resp.status_code} body={resp.text[:500]}'
                )
            data = resp.json()
            if not isinstance(data, dict):
                raise QwenVLServiceError('Qwen-VL 返回不是 JSON 对象')
            return data

    async def analyze_video(
        self,
        *,
        video_url: str,
        fps: float | None = None,
    ) -> AnalyzeVideoResponse:
        """Analyze a video and extract voiceover script and analysis.

        Args:
            video_url: Publicly accessible URL of a video file.
            fps: Frame sampling fps in [0.1, 10]. If None, use settings default.

        Returns:
            AnalyzeVideoResponse: Parsed result plus raw text.
        """

        settings = get_settings()
        api_key = getattr(settings, 'dashscope_api_key', None)
        base_url = getattr(settings, 'qwen_base_url', None)
        model = getattr(settings, 'qwen_vl_model', None)
        timeout_seconds = int(getattr(settings, 'qwen_vl_timeout_seconds', 180))
        default_fps = float(getattr(settings, 'qwen_vl_fps', 2.0))

        if not api_key:
            raise QwenVLServiceError('未配置 DASHSCOPE_API_KEY')
        if not base_url:
            raise QwenVLServiceError('未配置 QWEN_BASE_URL')
        if not model:
            raise QwenVLServiceError('未配置 QWEN_VL_MODEL')

        use_fps = default_fps if fps is None else float(fps)
        use_fps = max(0.1, min(10.0, use_fps))

        prompt = (
            '请分析该视频并严格只输出 JSON（不要 markdown、不要多余文字），JSON 结构如下：\n'
            '{\n'
            '  "voiceover_script": "从视频中提取的口播逐字稿（如果没有则为空字符串）",\n'
            '  "analysis": "对视频内容的解析（可包含要点、结构、时间轴等）"\n'
            '}\n'
            '要求：中文输出；不要编造未出现的信息；如果无法确定请说明“不确定”。'
        )

        payload: dict[str, Any] = {
            'model': model,
            'messages': [
                {
                    'role': 'user',
                    'content': [
                        {
                            'type': 'video_url',
                            'video_url': {'url': video_url},
                            'fps': use_fps,
                        },
                        {'type': 'text', 'text': prompt},
                    ],
                }
            ],
            'temperature': 0.2,
            'max_tokens': 2048,
        }

        raw = await self._call_chat_completions(
            base_url=base_url,
            api_key=api_key,
            payload=payload,
            timeout_seconds=timeout_seconds,
        )
        text = _extract_openai_text(raw)
        parsed = _best_effort_parse_json(text)
        if not parsed:
            return AnalyzeVideoResponse(
                voiceover_script='',
                analysis=text,
                raw=text,
                used_model=model,
            )

        voiceover_script = parsed.get('voiceover_script')
        analysis = parsed.get('analysis')

        return AnalyzeVideoResponse(
            voiceover_script=str(voiceover_script or '').strip(),
            analysis=str(analysis or '').strip(),
            raw=text,
            used_model=model,
        )


qwen_vl_service = QwenVLService()

