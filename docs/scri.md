## Gemini 与 DeepSeek 脚本生成：调用方式 / 配置 / 参数（可迁移）

本文以当前项目实现为准，整理其它项目可直接复用的“脚本生成”调用方式，覆盖：

- **DeepSeek**（`deepseek-chat` / `deepseek-reasoner`）
- **Gemini 3（通过 GRSAI 代理，OpenAI 兼容）**（`gemini-3-*`）
- **如何获取配置**（环境变量键名、可选项）
- **请求参数**（后端接口、body 字段、query 参数）
- **联网搜索 enableSearch 的行为差异**

> 重要：本项目脚本生成统一走后端 `/api/scripts/generate`，由后端按 `model` 路由到 DeepSeek 或 Gemini。

---

## 1) 后端对外接口（你自己的系统）

### 1.1 生成脚本

- **POST** `/api/scripts/generate?model=<MODEL_ID>`
- **Auth**：需要 `Authorization: Bearer <accessToken>`
- **Body**：`GenerateScriptRequest`（见 `content-creation-backend/src/models/schemas/script.py`）

**Body 字段（前端传参名）**

- `inspiration`：string（创意文本）
- `style`：string（脚本风格 id，例如 `storytelling` / 自定义风格 id）
- `totalDuration`：number（秒）
- `segmentDuration`：number（秒，>=4）
- `projectId`：number?（可选，不传则后端自动创建项目）
- `generationMode`：string?（默认 `step_by_step`）
- `referenceImageUrls`：string[]?（可选：参考图 URL，会触发视觉分析）
- `enableSearch`：boolean（可选：是否开启联网搜索）

**示例请求**

```bash
curl -X POST "http://localhost:8000/api/scripts/generate?model=deepseek-reasoner" \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "inspiration": "大健康赛道：睡前刷手机影响睡眠，给出科学依据与可执行建议",
    "style": "storytelling",
    "totalDuration": 20,
    "segmentDuration": 4,
    "enableSearch": false
  }'
```

### 1.2 优化脚本（同样支持 DeepSeek / Gemini）

- **POST** `/api/scripts/{scriptId}/optimize?model=<MODEL_ID>`
- **Body**：
  - `optimization`：string（优化方向/补充策略）
  - `enableSearch`：boolean（可选）

---

## 2) model 参数怎么选（关键）

后端路由选择逻辑在 `content-creation-backend/src/services/llm_service.py` 的 `LLMService.generate_script()`：

### 2.1 DeepSeek（直连 DeepSeek API）

可用（示例）：

- `deepseek-chat`：非推理模式（默认值）
- `deepseek-reasoner`：推理模式（思考更久；注意超时）

行为要点：

- DeepSeek API Base：固定 `https://api.deepseek.com/v1/chat/completions`
- `deepseek-reasoner` **不支持 temperature**：后端会自动移除 temperature

### 2.2 Gemini 3（GRSAI 代理，OpenAI 兼容）

后端判断条件是：`model.startswith("gemini-3")`。

推荐用法（示例）：

- `gemini-3-pro-low`：低思考（后端会把 thinking_level 识别为 low）
- `gemini-3-pro-high`：高思考（后端会把 thinking_level 识别为 high）

注意：

- 后端实际调用的模型名会被固定为 `gemini-3-pro`
- 仍然走 OpenAI 兼容的 `/v1/chat/completions`，并对 `<think>...</think>` 做清理

---

## 3) enableSearch（联网搜索）怎么生效

### 3.1 DeepSeek + enableSearch=true 的特殊点

在本项目里：

- 当 `model` 是 deepseek 系列且 `enableSearch=true` 时，**不会直连 DeepSeek**。
- 而是改走百炼（DashScope OpenAI 兼容）来提供联网能力：
  - `deepseek-chat/deepseek-v3/deepseek-v3.2` → 映射为 `deepseek-v3.2`
  - `deepseek-reasoner` → 映射为 `deepseek-r1`

因此 DeepSeek 开启联网搜索时，需要配置 **DASHSCOPE_API_KEY**（见第 4 节）。

### 3.2 Gemini + enableSearch=true

Gemini 3 开启联网搜索时，后端会在 payload 里附加：

- `tools: [{"google_search": {}}]`

（通过 GRSAI 代理转发，保持 Gemini 3 的搜索工具语义）

---

## 4) 需要的配置（env / settings）

配置读取位置：`content-creation-backend/src/config/settings.py`

### 4.1 DeepSeek 需要的 Key（后端）

当前 DeepSeekService 支持多种键名（优先级见代码）：

```bash
# 推荐：统一使用 DEEP_SEEK
DEEP_SEEK="your_deepseek_api_key"

# 兼容写法（任意一个生效即可）
DEEPSEEK_API_KEY="your_deepseek_api_key"
deepseek_api_key="your_deepseek_api_key"
```

注意：

- 代码里 DeepSeek base_url 当前写死为 `https://api.deepseek.com`

### 4.2 Gemini 3（GRSAI 代理）需要的 Key（后端）

Gemini3Service 的 Key 优先级是：

1) `GRSAI_KEY`
2) `GEMINI_API_KEY`
3) `GEMINI3_API_KEY`

推荐配置：

```bash
# 推荐：优先使用 GRSAI_KEY
GRSAI_KEY="your_grsai_key"

# 可选
GEMINI_API_KEY="your_gemini_key"
GEMINI3_API_KEY="your_gemini_key"

# 可选：代理地址与超时
GEMINI_BASE_URL="https://grsai.dakka.com.cn"
GEMINI_TIMEOUT="300"
```

### 4.3 DeepSeek 开启联网搜索（必须配置百炼）

如果你会用 `enableSearch=true`，需要：

```bash
DASHSCOPE_API_KEY="your_dashscope_api_key"
QWEN_BASE_URL="https://dashscope.aliyuncs.com/compatible-mode/v1"
```

（原因见第 3.1：DeepSeek 联网走百炼映射模型）

---

## 5) 超时与稳定性建议（迁移时别踩坑）

- **DeepSeek reasoner**：后端 httpx 超时是 300s；建议前端/调用方超时设置 >= 300s（最好 6 分钟）
- **Gemini 3**：默认 300s；同样建议调用方超时 >= 300s
- 前端本项目对 `/scripts/generate` 的 axios timeout 是 180s；如果你在别的项目要用 `deepseek-reasoner`/`gemini-3-pro-high`，建议把前端超时提高

---

## 6) 迁移清单（其它项目需要复制哪些代码）

后端建议直接迁移（或按同等逻辑实现）：

- `content-creation-backend/src/api/routers/scripts.py`（对外 API：`/scripts/generate` / `optimize`）
- `content-creation-backend/src/services/script_service.py`（组装 prompt、视觉分析、分段解析）
- `content-creation-backend/src/services/llm_service.py`（DeepSeek/Gemini 调用与路由）
- `content-creation-backend/src/models/schemas/script.py`（请求/响应结构）
- `content-creation-backend/src/config/settings.py`（env 读取）

