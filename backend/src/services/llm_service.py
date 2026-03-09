"""LLM integration service (DeepSeek + Gemini 3 via GRSAI).

All external LLM calls are encapsulated here (httpx + retries).
"""

from __future__ import annotations

import logging
import re
from typing import Any, Literal

import httpx
from tenacity import (
    retry,
    retry_if_not_exception_type,
    stop_after_attempt,
    wait_exponential,
)

from config.settings import get_settings
from utils.exceptions import AppError

logger = logging.getLogger(__name__)


class LLMServiceError(AppError):
    """Raised when LLM call fails."""


class LLMServiceNonRetryableError(LLMServiceError):
    """Raised when error should trigger immediate fallback."""


def _strip_think(text: str) -> str:
    return re.sub(r'<think>.*?</think>', '', text, flags=re.DOTALL).strip()


def _extract_openai_text(payload: dict[str, Any]) -> str:
    choices = payload.get('choices')
    if not isinstance(choices, list) or not choices:
        raise LLMServiceError('LLM 返回结构异常：缺少 choices')
    msg = choices[0].get('message') if isinstance(choices[0], dict) else None
    if not isinstance(msg, dict):
        raise LLMServiceError('LLM 返回结构异常：缺少 message')
    content = msg.get('content')
    if isinstance(content, str) and content.strip():
        return content
    raise LLMServiceError('LLM 返回结构异常：缺少 content')


class LLMService:
    """Unified LLM routing service."""

    @retry(
        stop=stop_after_attempt(2),
        wait=wait_exponential(min=1, max=8),
        retry=retry_if_not_exception_type(LLMServiceNonRetryableError),
    )
    async def _call_openai_compat(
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
                f'{base_url.rstrip("/")}/v1/chat/completions',
                headers={'Authorization': f'Bearer {api_key}'},
                json=payload,
            )
            if resp.status_code >= 400:
                if resp.status_code >= 500:
                    raise LLMServiceNonRetryableError(
                        f'LLM 调用失败 status={resp.status_code} body={resp.text[:500]}'
                    )
                raise LLMServiceError(
                    f'LLM 调用失败 status={resp.status_code} body={resp.text[:500]}'
                )
            data = resp.json()
            if not isinstance(data, dict):
                raise LLMServiceError('LLM 返回不是 JSON 对象')
            return data

    async def generate_text(
        self,
        *,
        model: str,
        system_prompt: str,
        user_prompt: str,
        enable_search: bool = False,
    ) -> str:
        """Generate text via specified model id."""

        settings = get_settings()

        if model.startswith('gemini-3'):
            if not settings.grsai_key:
                raise LLMServiceError('未配置 GRSAI_KEY/GEMINI_API_KEY')
            thinking_level: Literal['low', 'high'] = (
                'high' if model.endswith('-high') else 'low'
            )
            payload: dict[str, Any] = {
                'model': 'gemini-3-pro',
                'messages': [
                    {'role': 'system', 'content': system_prompt},
                    {'role': 'user', 'content': user_prompt},
                ],
                'temperature': 0.7,
                'thinking_level': thinking_level,
            }
            if enable_search:
                payload['tools'] = [{'google_search': {}}]

            raw = await self._call_openai_compat(
                base_url=settings.gemini_base_url,
                api_key=settings.grsai_key,
                payload=payload,
                timeout_seconds=settings.gemini_timeout_seconds,
            )
            return _strip_think(_extract_openai_text(raw))

        if model.startswith('deepseek-'):
            if not settings.deepseek_api_key:
                raise LLMServiceError('未配置 DEEP_SEEK/DEEPSEEK_API_KEY')
            payload = {
                'model': model,
                'messages': [
                    {'role': 'system', 'content': system_prompt},
                    {'role': 'user', 'content': user_prompt},
                ],
            }
            if model != 'deepseek-reasoner':
                payload['temperature'] = 0.7

            raw = await self._call_openai_compat(
                base_url='https://api.deepseek.com',
                api_key=settings.deepseek_api_key,
                payload=payload,
                timeout_seconds=300,
            )
            return _extract_openai_text(raw).strip()

        raise LLMServiceError(f'不支持的模型：{model}')

    async def generate_text_with_fallback(
        self,
        *,
        primary_model: str,
        fallback_model: str,
        system_prompt: str,
        user_prompt: str,
        enable_search: bool = False,
    ) -> tuple[str, str]:
        """Try primary model, then fallback model.

        Returns:
            (text, used_model)
        """

        try:
            return (
                await self.generate_text(
                    model=primary_model,
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    enable_search=enable_search,
                ),
                primary_model,
            )
        except Exception:
            logger.exception('Primary LLM failed model=%s', primary_model)
            return (
                await self.generate_text(
                    model=fallback_model,
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    enable_search=enable_search,
                ),
                fallback_model,
            )


llm_service = LLMService()

