"""Script generation domain service."""

from __future__ import annotations

import logging
import re

from sqlalchemy.ext.asyncio import AsyncSession

from db.repositories.user_repository import UserRepository
from schemas.script import GenerateScriptRequest, GenerateScriptResponse
from services.llm_service import LLMServiceError, llm_service
from utils.exceptions import AppError

logger = logging.getLogger(__name__)


class ScriptServiceError(AppError):
    """Raised when script generation fails."""


class ScriptService:
    """Script generation service."""

    def __init__(self) -> None:
        self._user_repo = UserRepository()

    _DEFAULT_PROMPT_TEMPLATE = """你是大健康领域的爆款视频内容策划专家。你的任务是基于用户选题，创作符合“热点话题+主流情绪+大众共鸣”公式的15-20秒竖屏视频脚本。

一、脚本结构与逻辑判定（第一优先级）
请先分析选题，严格从以下对应结构中选择：
1. [健康人物类]（根据脑图规范）
- 长寿人物（娱乐版）：[反常识人物 → 极端结果 → 方法拆解 → 普通人可学]。节奏：2s/镜，轻励志风。
- 长寿人物（干货版）：[权威背书 → 痛点悬念 → 条列干货]。节奏：高频抽帧，Phonk音乐，强卡点。

2. [行为/医疗/器械/营养类]（6选1判定）
- ⚡ 对比-反转型：含“误区/错误/别再”。结构：错误示范 → 正确方式 → 效果对比。
- 🔍 揭秘-科普型：含“为什么/真相/揭秘”。结构：抛好奇疑问 → 第一层揭秘 → 深入机制 → 总结金句。
- 🔧 问题-解决型：含“产品/功效/痛点”。结构：痛点场景 → 严重性分析 → 方案优势 → 效果呈现。
- 📊 清单-盘点型：含“N个/清单/必知”。结构：主题导入 → 要点1-2 → 要点3-4 → 行动建议。
- 🏭 过程-展示型：含“如何/怎么/步骤”。结构：引入主题 → 过程前半段 → 过程后半段 → 成果总结。
- 📖 故事-启发型：含“情感/焦虑/改变”。结构：典型场景 → 冲突转折 → 新法实践 → 升华主题。

二、创作要求与爆款公式（核心准则）
1. 热点话题：必须在前3秒将健康选题与社会痛点结合。
2. 主流情绪：围绕“生老病死、爱恨情仇”，设计明确情绪曲线。
3. 大众共鸣：拒绝说教，使用具体场景，让用户产生“我也是/太真实了”感受。

三、专业性与合规要求（红线检查）
1. 科学依据：科普类必须提示“加入论文截图/封面”，使用类比或可视化降低理解门槛。
2. 合规红线：严禁“100%、彻底治愈、必定、绝对安全”等词汇。
3. 特殊提示：如需，必须标注孕妇、儿童或慢性病患者提示。

四、输出格式（针对15-20s竖屏优化）
时长/规格：15-20s / 9:16竖屏。

📋 脚本定位
- [结构名称]
- [选择理由]
- [风格建议(BGM/节奏)]

💡 核心创意
- 50字内说明故事与前3秒视觉钩子。

📝 极简模块化脚本
- 按所选结构分部分输出。
- 每部分文案控制在15-20字以内。

第X部分：[名称]
💬 传达核心：[一句话话术]
🖼️ 视觉重点：[点到为止，如：叠加论文、快速切片、醒目大标题]

五、质量标准（终审标准）
1. 结构清晰：一眼看懂框架，逻辑连贯。
2. 表达情绪：情绪曲线有起伏，共鸣点击中痛点。
3. 转化导向：科普类给认知，广告类给冲动。

特别提醒：
- 严禁写时间轴分镜。
- 按内容模块划分，重点是“说什么”，不是“怎么拍”。
- 不要向用户追问，直接输出最终脚本。
- 禁止输出任何开场白或说明性前缀。
- 输出必须直接从“📋 脚本定位”开始，不要出现以下句式：
  - “根据您的选题……”
  - “这属于典型的……”
  - “为了在15-20秒内……”
  - “以下是为您策划的爆款视频脚本：”

现在请开始策划！
用户选题分类：{分类}
具体选题：{具体选题}
"""

    def _render_prompt(self, template: str, inspiration: str) -> str:
        normalized = inspiration.strip()
        category = '未分类'
        topic = normalized
        segments = [part.strip() for part in normalized.replace(';', '；').split('；') if part.strip()]
        for segment in segments:
            if segment.startswith('分类：') and len(segment) > 3:
                category = segment.replace('分类：', '', 1).strip() or category
            elif segment.startswith('具体选题：') and len(segment) > 5:
                topic = segment.replace('具体选题：', '', 1).strip() or topic
        rendered = (
            template.replace('{用户输入的选题}', normalized)
            .replace('{inspiration}', normalized)
            .replace('{分类}', category)
            .replace('{具体选题}', topic)
        )
        if rendered == template:
            rendered = (
                f'{template}\n\n用户选题分类：{category}\n具体选题：{topic}\n原始输入：{normalized}'
            )
        return rendered

    def _sanitize_generated_script(self, text: str) -> str:
        """Remove common explanatory preface before formal script body."""

        normalized = text.strip()
        anchor = normalized.find('📋 脚本定位')
        if anchor > 0:
            normalized = normalized[anchor:].strip()
        lines = normalized.splitlines()
        filtered = [
            line
            for line in lines
            if not re.match(
                r'^\s*(根据您的选题|这属于典型的|为了在15-20秒内|以下是为您策划的爆款视频脚本)',
                line,
            )
        ]
        return '\n'.join(filtered).strip()

    async def get_effective_prompt_template(
        self,
        session: AsyncSession,
        *,
        user_id: int,
    ) -> str:
        user = await self._user_repo.get_by_id(session=session, user_id=user_id)
        if user and user.script_prompt and user.script_prompt.strip():
            return user.script_prompt.strip()
        return self._DEFAULT_PROMPT_TEMPLATE.strip()

    async def update_prompt_template(
        self,
        session: AsyncSession,
        *,
        user_id: int,
        prompt: str,
    ) -> str:
        user = await self._user_repo.get_by_id(session=session, user_id=user_id)
        if not user:
            raise ScriptServiceError('用户不存在')
        normalized = prompt.strip()
        user.script_prompt = normalized if normalized else None
        session.add(user)
        await session.flush()
        return (user.script_prompt or self._DEFAULT_PROMPT_TEMPLATE).strip()

    async def generate(
        self,
        *,
        session: AsyncSession,
        request: GenerateScriptRequest,
        model: str | None,
        user_id: int,
    ) -> GenerateScriptResponse:
        """Generate script for a given topic/inspiration.

        Args:
            request: Request body.
            model: Optional model id. If not provided, uses Gemini high then DeepSeek.
            user_id: Current user id.

        Returns:
            GenerateScriptResponse: Generated script.
        """

        system_prompt = "你是大健康领域的爆款视频内容策划专家。"
        if request.prompt and request.prompt.strip():
            prompt_template = request.prompt.strip()
        else:
            prompt_template = await self.get_effective_prompt_template(
                session,
                user_id=user_id,
            )
        user_prompt = self._render_prompt(prompt_template, request.inspiration.strip())

        try:
            if model:
                text = await llm_service.generate_text(
                    model=model,
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    enable_search=request.enableSearch,
                )
                used_model = model
            else:
                text, used_model = await llm_service.generate_text_with_fallback(
                    primary_model='gemini-3-pro-high',
                    fallback_model='deepseek-reasoner',
                    system_prompt=system_prompt,
                    user_prompt=user_prompt,
                    enable_search=request.enableSearch,
                )

            sanitized = self._sanitize_generated_script(text)
            if not sanitized:
                raise ScriptServiceError('脚本生成为空')

            return GenerateScriptResponse(
                script=sanitized,
                meta={'used_model': used_model, 'user_id': user_id},
            )
        except LLMServiceError as exc:
            logger.exception('LLM error while generating script')
            raise ScriptServiceError(str(exc)) from exc
        except Exception as exc:
            logger.exception('Unexpected error while generating script')
            raise ScriptServiceError('脚本生成失败') from exc


script_service = ScriptService()

