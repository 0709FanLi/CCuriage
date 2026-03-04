"""Generate social titles/caption based on video analysis via Gemini."""

from __future__ import annotations

import json
import logging
import re
from typing import Any

from services.llm_service import llm_service
from schemas.vl_social import (
    GenerateSocialKitRequest,
    GenerateSocialKitResponse,
    SocialTitles,
)
from utils.exceptions import AppError

logger = logging.getLogger(__name__)


class VLSocialServiceError(AppError):
    """Raised when social kit generation fails."""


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
    m = re.search(r'\{[\s\S]*\}', raw)
    if not m:
        return None
    try:
        data = json.loads(m.group(0))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def _normalize_tag(tag: str) -> str:
    t = str(tag or '').strip()
    if not t:
        return ''
    if not t.startswith('#'):
        t = f'#{t}'
    return t


class VLSocialService:
    """Service generating social kit from video analysis."""

    async def generate(
        self,
        *,
        request: GenerateSocialKitRequest,
        model: str = 'gemini-3-pro-high',
    ) -> GenerateSocialKitResponse:
        """Generate titles and caption via Gemini based on strategies.

        Args:
            request: Input containing voiceover + analysis.
            model: Gemini model id (OpenAI-compat via GRSAI).

        Returns:
            GenerateSocialKitResponse: Titles A/B/C, caption, tags.
        """

        topic = (request.topic_title or '').strip()
        topic_tags = [str(x).strip() for x in (request.topic_tags or []) if str(x).strip()]
        topic_tags_text = '、'.join(topic_tags[:6]) if topic_tags else ''

        system_prompt = (
            '你是一位资深健康内容顾问，擅长把视频内容提炼成克制、专业、带温度的短视频标题与发布文案。'
            '你输出必须严格是 JSON（不要 markdown，不要多余解释）。'
        )

        # User-provided strategies (verbatim)
        title_strategy = (
            '【标题策略】：\n'
            '- 标题A（好奇心/预警）：揭示身体不为人知的隐秘信号。\n'
            '- 标题B（干货/教程）：提供一个清晰的认知提升或解决方案。\n'
            '- 标题C（共鸣/反直觉）：纠正大众常见的健康误区。\n'
            '要求：每个标题 12-22 字，中文，避免夸大与绝对化措辞。'
        )

        caption_strategy = (
            '【文案策略】：\n'
            '- 采用“症状触发”逻辑：不提年龄性别，直接描述身体感受（如：脑雾、晨起浮肿、莫名疲劳、肤色暗沉）。\n'
            '- 语感：专业、克制、且带有温度，像是一位资深健康顾问的私藏笔记。\n'
            '- 结构：[Hook 黄金3秒钩子] + [Body 原理解析] + [Ending 互动留白]。\n'
            '要求：中文；不输出诊断结论；给出温和建议（如“建议尽快就医/筛查/咨询专业人士”）。'
        )

        context = (
            f'【视频解析（analysis）】\n{request.analysis.strip()}\n\n'
            f'【口播文案（voiceover_script）】\n{request.voiceover_script.strip()}\n\n'
        )
        if topic:
            context += f'【选题】{topic}\n'
        if topic_tags_text:
            context += f'【选题标签】{topic_tags_text}\n'

        output_spec = (
            '请严格输出 JSON：\n'
            '{\n'
            '  "titles": {\n'
            '    "title_a": "...",\n'
            '    "title_b": "...",\n'
            '    "title_c": "..."\n'
            '  },\n'
            '  "caption": "多段落文本，包含 Hook/Body/Ending，用换行分隔",\n'
            '  "tags": ["#标签1","#标签2","#标签3","#标签4","#标签5"]\n'
            '}\n'
            'tags 要求：与健康科普/卒中预警等相关，5 个以内，去重。'
        )

        user_prompt = f'{context}\n{title_strategy}\n\n{caption_strategy}\n\n{output_spec}'

        # Prefer Gemini for richer social copy, but always fallback to DeepSeek
        # when Gemini times out or fails.
        used_model = model
        if model.startswith('gemini-3'):
            raw_text, used_model = await llm_service.generate_text_with_fallback(
                primary_model=model,
                fallback_model='deepseek-reasoner',
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                enable_search=False,
            )
            if used_model != model:
                logger.warning(
                    'Social-kit fallback triggered: primary=%s fallback=%s',
                    model,
                    used_model,
                )
        else:
            raw_text = await llm_service.generate_text(
                model=model,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                enable_search=False,
            )

        parsed = _best_effort_parse_json(raw_text)
        if not parsed:
            raise VLSocialServiceError('Gemini 输出无法解析为 JSON')

        titles_obj = parsed.get('titles')
        if not isinstance(titles_obj, dict):
            raise VLSocialServiceError('Gemini 输出缺少 titles 对象')

        titles = SocialTitles(
            title_a=str(titles_obj.get('title_a') or '').strip(),
            title_b=str(titles_obj.get('title_b') or '').strip(),
            title_c=str(titles_obj.get('title_c') or '').strip(),
        )
        caption = str(parsed.get('caption') or '').strip()
        tags_raw = parsed.get('tags')
        tags_list: list[str] = []
        if isinstance(tags_raw, list):
            seen: set[str] = set()
            for x in tags_raw[:10]:
                t = _normalize_tag(str(x))
                if not t:
                    continue
                if t in seen:
                    continue
                seen.add(t)
                tags_list.append(t)
                if len(tags_list) >= 5:
                    break

        return GenerateSocialKitResponse(
            titles=titles,
            caption=caption,
            tags=tags_list,
            used_model=used_model,
            raw=raw_text,
        )


vl_social_service = VLSocialService()

