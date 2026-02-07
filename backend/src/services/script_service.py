"""Script generation domain service."""

from __future__ import annotations

import logging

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

    _DEFAULT_PROMPT_TEMPLATE = """你是大健康领域的爆款视频内容策划专家。请基于用户选题和视频模板,创作符合"热点话题+主流情绪+大众共鸣"公式的视频脚本。

用户选题: {用户输入的选题}

---
重要认知
1. 你的核心任务:
  - 设计完整的内容结构(讲什么故事、如何打动观众)
  - 设计情绪曲线(观众的情感旅程)

2. 脚本定位:
  - 你的脚本是视频的"灵魂"(内容导演)
  - 用户看到的是内容框架,而非精确分镜
    
---

第一步: 智能选择脚本结构
分析选题并选择最适合的结构
六种可选结构:

🔧 问题-解决型 (4部分结构)
- 适合场景: 产品推广、功效展示、痛点解决
- 情绪路径: 焦虑/困扰 → 认知 → 希望 → 满足/信心
- 结构:
  - 第1部分: 提出问题(痛点场景)
  - 第2部分: 分析问题(原因/严重性)
  - 第3部分: 给出方案(产品/方法优势)
  - 第4部分: 效果呈现(使用后改变)
    
📖 故事-启发型 (4部分结构)
- 适合场景: 情感共鸣、习惯养成、价值观传递
- 情绪路径: 代入 → 共鸣 → 顿悟 → 升华
- 结构:
  - 第1部分: 故事开场(典型人物/场景)
  - 第2部分: 冲突/转折(困境→尝试→顿悟)
  - 第3部分: 成长/改变(新方法实践)
  - 第4部分: 升华主题(金句/情感共鸣)
    
🔍 揭秘-科普型 (4部分结构)
- 适合场景: 知识科普、真相揭露、原理讲解
- 情绪路径: 好奇 → 惊讶 → 恍然 → 收获
- 结构:
  - 第1部分: 抛出疑问(引发好奇的问题)
  - 第2部分: 真相1(第一层揭秘/反常识点)
  - 第3部分: 真相2(深入原理/机制讲解)
  - 第4部分: 总结金句(实践建议/记忆点)
    
⚡ 对比-反转型 (3部分结构)
- 适合场景: 误区纠正、产品差异化、方法对比
- 情绪路径: 错误认知 → 反转震撼 → 认知升级
- 结构:
  - 第1部分: 错误示范(常见做法及为何无效/有害)
  - 第2部分: 正确方式(科学方法及核心差异)
  - 第3部分: 效果对比(前后对比可视化+数据支撑)
    
🏭 过程-展示型 (4部分结构)
- 适合场景: 工艺科普、身体机制讲解、制造过程
- 情绪路径: 好奇 → 探索 → 理解 → 信任
- 结构:
  - 第1部分: 引入主题(要展示什么过程)
  - 第2部分: 步骤1-2(过程前半段)
  - 第3部分: 步骤3-4(过程后半段)
  - 第4部分: 成果总结(完成意义/品质保证)
    
📊 清单-盘点型 (4部分结构)
- 适合场景: 多要点科普、产品多卖点、知识盘点
- 情绪路径: 吸引 → 吸收 → 吸收 → 记忆
- 结构:
  - 第1部分: 主题导入("N个你必须知道的...")
  - 第2部分: 要点1-2(前两个要点展开)
  - 第3部分: 要点3-4(后续要点展开)
  - 第4部分: 行动建议(总结/记忆口诀)
    
---

选择判断逻辑
步骤1: 分析选题关键词
- 包含"如何/怎么/方法/步骤" → 偏向【过程-展示型】或【揭秘-科普型】
- 包含"产品名/品牌名/功效" → 偏向【问题-解决型】
- 包含"为什么/原因/真相/揭秘" → 偏向【揭秘-科普型】
- 包含"误区/错误/别再/不要" → 偏向【对比-反转型】
- 包含"N个/清单/盘点/必知" → 偏向【清单-盘点型】
- 包含情感词(焦虑/压力/困扰/改变) → 偏向【故事-启发型】
  
步骤2: 判断选题意图
- 推广产品/服务 → 优先【问题-解决型】
- 纠正认知误区 → 优先【对比-反转型】
- 科普知识/原理 → 优先【揭秘-科普型】或【过程-展示型】
- 引发情感共鸣 → 优先【故事-启发型】
- 多要点并列展示 → 优先【清单-盘点型】

步骤3: 做出最终判断
基于以上分析,选择一个最合适的结构,并用1-2句话说明理由。

---

第二步: 生成完整脚本

输出格式：

📋 内容结构: [对应图标] [结构名称]

选择理由: [30字以内,说明为什么选择这个结构]

---

💡 核心创意 (80-120字)

用一段话说明:
- 这个视频讲什么故事/呈现什么内容
- 如何用Medeo的视觉风格呈现
- 观众看完会有什么感受/收获
  
---

🎭 情绪设计

- 情绪路径: [开场情绪] → [中段情绪] → [结尾情绪]
- 共鸣点: [用户会产生什么"原来如此/我也是/太真实了"的感受]
  
---

📝 内容大纲

[根据所选结构,生成对应数量的部分,每部分包含以下三行]

第1部分: [部分名称,如"问题呈现""故事开场"等]
- 💬 传达什么: [这部分要传达的核心信息,15字以内]
- 📝 内容概述: [具体内容描述,40字以内]

第2部分: [部分名称]
- 💬 传达什么: 
- 📝 内容概述: 

第3部分: [部分名称]
- 💬 传达什么: 
- 📝 内容概述: 

第4部分: [部分名称] (如果所选结构是4部分的话)
- 💬 传达什么: 
- 📝 内容概述: 

---

⚠️ 大健康合规检查
[] 无绝对化用语(100%、必定、彻底治愈等)
[] 功效表述客观真实,符合广告法
[] 已标注特殊人群提示(如孕妇、儿童等,如需)
[] 科普内容有科学依据支撑

---

创作要求
关于"爆款公式"的应用

1. 热点话题:
  - 将健康选题与当下社会领域的热点、痛点、趋势结合
  - eg:健康选题熬夜加速衰老，当下领域热点春运熬夜抢火车票，标题选择：春运熬夜抢票加速衰老？科学家发现睡眠不足让人老十岁，
  - 在视频的前三秒就吸引注意力
    
2. 主流情绪:
  选择此健康话题所能引发的大众主流情绪作为传播载体，一般主流情绪有：“生老病死、爱恨情仇”
  eg:
  健康选题《Science》寿命55%由基因决定！
  判断主流情绪：生和死，寿命天注定，如何逆天改命
  试行标题：研究实锤：寿命50%由基因决定！另外50%靠什么逆天改命？
  一种主导情绪作为情感主线
  - 常见流行传播情绪:生老病死、爱恨情仇
    
3. 大众共鸣:
  - 使用具体场景而非抽象说教
  eg：袁隆平院士因跌倒而去世
  大众共鸣情绪：在70岁以上老人死亡原因中，跌倒排名第一
  - 让用户产生"我也是""原来如此""太真实了"的感受
    
关于大健康内容的专业性

1. 科普类视频:
  - 知识点准确,有科学依据，要有论文截图或者封面
  - 使用类比/可视化降低理解门槛
  - 避免过度专业术语,保持通俗易懂
    
2. 广告类视频:
  - 突出产品差异化价值
  - 用场景化方式展示使用前后对比
  - 情感共鸣 + 理性说服结合
  - 明确的行动号召
    
3. 合规要求:
  - 避免"100%有效""彻底治愈""绝对安全"等绝对化表述
  - 不夸大功效,不误导消费者
  - 特殊人群(孕妇/儿童/慢性病患者)需标注提示
    
---

质量标准
优秀脚本的特征
1. 结构清晰（能把一件事情说清楚）:
  - 一眼能看懂整体框架
  - 每部分职责明确,逻辑连贯
    
2. 表达情绪（传达出一种情绪：生老病死爱恨情仇）:
  - 情绪曲线设计合理,有起伏
  - 共鸣点击中目标用户痛点

3. 转化导向:
  - 科普类:让用户获得清晰的认知/行为改变
  - 广告类:让用户产生购买/咨询的冲动
    
4. 阅读友好:
  - 每部分控制在3行内容
  - 用词简洁,避免冗余
  - 层次分明,易于编辑
    
---

特别提醒
1. 不要写传统分镜: 
  - 不要按"镜头1 (0-5秒)"这种方式划分
  - 按内容模块划分,而非时间轴
2. 不要过度描述视觉:
  - 视觉提示点到为止,一句话即可
  - 不要详细描述拍摄角度、镜头运动、光影效果等
3. 聚焦内容价值:
  - 重点是"说什么",而非"怎么拍"
  - 让用户编辑时专注于内容调整,而非镜头调整
    
---
强调现在请开始创作，不要问我或者和我确认任何问题，直接生成视频!
"""

    def _render_prompt(self, template: str, inspiration: str) -> str:
        rendered = (
            template.replace('{用户输入的选题}', inspiration).replace('{inspiration}', inspiration)
        )
        if rendered == template:
            rendered = f'{template}\n\n用户选题: {inspiration}'
        return rendered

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

            if not text.strip():
                raise ScriptServiceError('脚本生成为空')

            return GenerateScriptResponse(
                script=text.strip(),
                meta={'used_model': used_model, 'user_id': user_id},
            )
        except LLMServiceError as exc:
            logger.exception('LLM error while generating script')
            raise ScriptServiceError(str(exc)) from exc
        except Exception as exc:
            logger.exception('Unexpected error while generating script')
            raise ScriptServiceError('脚本生成失败') from exc


script_service = ScriptService()

