## 热点情报（Hotspots）前后端接入与配置（可复用）

本文总结“页面里如何拿到热点数据”的**前端入口**、**后端接口**、**Coze 配置**与**调试 Demo**，方便其它项目复用同一套逻辑。

---

## 1) 数据流总览（页面 → 后端 → 外部服务）

- **页面侧（前端）**
  - 拉取“今日热点列表” → 展示在侧边栏/列表组件
  - 用户点击某条热点（title）→ 写入路由 query：`?hotspot=<title>`
  - 页面监听 `route.query.hotspot` → 自动请求“热点详情策略”
  - 用户可将策略内容一键写回输入框（用于脚本生成）

- **服务侧（后端）**
  - `GET /api/hotspots`：优先读数据库缓存快照；无缓存则调用 Coze 工作流拉取并写入缓存
  - `POST /api/hotspots/detail` 或 `GET /api/hotspots/detail?title=...`：调用 Coze Chat 获取策略分析
  - 应用启动后有后台任务：**每 2 小时**刷新一次热点缓存快照（不影响手动刷新）

---

## 2) 后端代码入口（FastAPI）

### 2.1 路由与挂载位置

- 路由文件：`content-creation-backend/src/api/routers/hotspots.py`
- 在应用中挂载：`content-creation-backend/src/main.py`
  - `app.include_router(hotspots.router, prefix="/api/hotspots", tags=["热点情报"])`

### 2.2 接口清单

#### A. 获取热点列表（今日热点）

- **方法**：`GET /api/hotspots`
- **返回**（后端统一响应外层）：`{ code, message, data }`
  - `data.daily_summary`: 今日总结
  - `data.hotspots`: 热点列表（每项包含 `title/track/source/angle`）
- **缓存策略**：
  - 先查 `HotspotSnapshot` 最新快照（存在则直接返回）
  - 没快照 → 调用 Coze 工作流 → 保存快照 → 返回

相关缓存服务：

- `content-creation-backend/src/services/hotspot_cache_service.py`
- 表结构：`content-creation-backend/src/models/tables/hotspot_snapshot.py`
  - 表名：`hotspot_snapshots`
  - 字段：`fetched_at`（拉取时间）、`daily_summary`、`hotspots(JSON)`

#### B. 获取热点详情策略（科学支撑/转化策略/建议结构）

- **方法**：`POST /api/hotspots/detail`
- **Body**：`{ "title": "..." }`
- **兼容 GET**：`GET /api/hotspots/detail?title=...`（更方便浏览器调试）
- **返回**（内层 data）：
  - `title`
  - `trust / conversion / structure` 三段结构（title + content）
  - 可选 `raw_content`（完整原文，便于排查解析问题）

Schema 位置（便于其它项目复用同名结构）：

- `content-creation-backend/src/models/schemas/hotspot.py`

### 2.3 后台定时刷新（每 2 小时）

应用启动时会创建后台任务刷新缓存（不强依赖，有异常会吞掉继续下一轮）：

- `content-creation-backend/src/main.py`（`lifespan()` 内 `hotspot_cache_loop()`）

---

## 3) 后端外部依赖：Coze 调用与配置

### 3.1 代码入口

- `content-creation-backend/src/services/coze_service.py`

CozeService 内部做了：

- **热点列表**：`POST {COZE_BASE_URL}/v1/workflow/stream_run`（workflow stream）
- **热点详情**：`POST {COZE_BASE_URL}/v3/chat`（chat stream）
- 自带短退避重试（热点列表 3 次），以及内容解析/清理逻辑

### 3.2 必要环境变量（其它项目照抄）

后端通过 `src/config/settings.py` 读取（Pydantic Settings），关键变量如下（用占位符，别提交真实 key）：

```bash
# 必填：Coze API Key（服务端调用）
COZE_API_KEY="your_coze_api_key"

# 必填：Coze bot_id（用于 /v3/chat 获取热点详情）
COZE_BOT_ID="your_bot_id"

# 选填：工作流 ID（用于 /v1/workflow/stream_run 获取热点列表）
# 注意：当前代码读取的是 COZE_WORKFLOW_ID（若不设，会使用 settings.py 中的默认值）
COZE_WORKFLOW_ID="your_workflow_id"

# 选填：Coze Base URL（默认 https://api.coze.cn）
COZE_BASE_URL="https://api.coze.cn"

# 选填：超时与轮询（一般不用改）
COZE_TIMEOUT="60"
COZE_POLL_INTERVAL="2"
COZE_MAX_POLL_TIME="300"
```

> 你的 `.env` 里有 `COZE_AGENT_ID` 等多种写法时，建议其它项目统一用 `COZE_WORKFLOW_ID`，避免“写了但代码没读到”的坑。

### 3.3 如何获取 Coze 的 Key / Bot ID / Workflow ID（配置指引）

> 以下为“配置步骤指引”，不同 Coze 版本/租户界面可能略有差异，但核心要点不变：**拿到 API Key、Bot ID、Workflow ID**。

- **COZE_API_KEY**
  - 在 Coze 控制台的「开发者/开放平台/Token/API Key」相关页面创建或复制
  - 形态通常为一段 token 字符串（示例：`sk-...` 或 `sat_...`，以你的控制台为准）
  - 用途：后端请求头 `Authorization: Bearer <COZE_API_KEY>`

- **COZE_BOT_ID**
  - 在「Bot 管理」里进入目标 Bot 详情页
  - 在详情/设置/分享链接/调试信息等区域找到 `bot_id`
  - 用途：`/v3/chat` 请求体里必须携带 `bot_id`

- **COZE_WORKFLOW_ID**
  - 在「工作流/Workflow」里进入目标工作流详情页
  - 通常在 URL 或详情面板可看到工作流 ID（也可能叫 workflow_id）
  - 用途：`/v1/workflow/stream_run` 请求体里的 `workflow_id`

- **COZE_BASE_URL**
  - 本项目默认使用 `https://api.coze.cn`
  - 如果你们用私有部署/代理网关，替换为对应域名即可

### 3.4 Coze 请求体样例（与当前代码一致）

#### A) 热点列表：Workflow Stream Run

后端实际请求（见 `CozeService.get_hotspots()`）：

- **URL**：`POST {COZE_BASE_URL}/v1/workflow/stream_run`
- **Headers**：
  - `Authorization: Bearer <COZE_API_KEY>`
  - `Content-Type: application/json`
- **JSON Body**：

```json
{
  "workflow_id": "<COZE_WORKFLOW_ID>",
  "parameters": {}
}
```

> 返回是 SSE/流式文本；当前实现会从 `data:` 行中取 `content`，并在其中提取 JSON 代码块（```json ... ```）。

#### B) 热点详情：Chat Stream

后端实际请求（见 `CozeService.get_hotspot_detail()`）：

- **URL**：`POST {COZE_BASE_URL}/v3/chat`
- **Headers**：
  - `Authorization: Bearer <COZE_API_KEY>`
  - `Content-Type: application/json`
- **JSON Body（示例）**：

```json
{
  "bot_id": "<COZE_BOT_ID>",
  "user_id": "user_hotspot_detail",
  "stream": true,
  "auto_save_history": false,
  "additional_messages": [
    {
      "role": "user",
      "content": "请针对以下热点标题，提供详细的内容策略分析：\n\n热点标题：<TITLE>\n\n请按照以下格式返回分析结果：\n\n## 🔬 科学支撑 (TRUST)\n...\n\n## 💡 转化策略 (CONVERSION)\n...\n\n## 📋 建议结构 (STRUCTURE)\n...",
      "content_type": "text"
    }
  ]
}
```

> 解析策略：代码会监听 `event: conversation.message.delta` 事件，把增量内容拼起来，直到 `conversation.chat.completed`。

### 3.5 最小可运行 Demo（其它项目直接复制）

#### A) Python（httpx）调用 Workflow 流式接口（热点列表）

```python
import json
import httpx


async def fetch_hotspots_stream(coze_base_url: str, api_key: str, workflow_id: str) -> str:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    async with httpx.AsyncClient(timeout=60.0) as client:
        async with client.stream(
            "POST",
            f"{coze_base_url}/v1/workflow/stream_run",
            headers=headers,
            json={"workflow_id": workflow_id, "parameters": {}},
        ) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line.startswith("data:"):
                    continue
                data_str = line[5:].strip()
                if not data_str or data_str in ("{}", "[DONE]"):
                    continue
                evt = json.loads(data_str)
                # Coze 这里常见：evt["content"] 是字符串（里面可能还是 JSON 字符串）
                content = evt.get("content", "")
                if content:
                    return content
    raise RuntimeError("No content from workflow stream")
```

#### B) Python（httpx）调用 Chat 流式接口（热点详情）

```python
import json
import httpx


async def fetch_hotspot_detail_stream(coze_base_url: str, api_key: str, bot_id: str, title: str) -> str:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    prompt = f"热点标题：{title}\n请输出 TRUST/CONVERSION/STRUCTURE 三段内容。"
    body = {
        "bot_id": bot_id,
        "user_id": "user_hotspot_detail",
        "stream": True,
        "auto_save_history": False,
        "additional_messages": [{"role": "user", "content": prompt, "content_type": "text"}],
    }

    content_acc = ""
    async with httpx.AsyncClient(timeout=300.0) as client:
        async with client.stream("POST", f"{coze_base_url}/v3/chat", headers=headers, json=body) as resp:
            resp.raise_for_status()
            current_event = None
            async for line in resp.aiter_lines():
                if line.startswith("event:"):
                    current_event = line[6:].strip()
                    continue
                if not line.startswith("data:"):
                    continue
                data_str = line[5:].strip()
                if not data_str or data_str == "[DONE]":
                    continue
                data = json.loads(data_str)
                if current_event == "conversation.message.delta":
                    # 不同版本字段可能不同：优先 content，其次 message.content/delta
                    chunk = data.get("content") or data.get("message", {}).get("content") or data.get("delta") or ""
                    content_acc += chunk
                if current_event == "conversation.chat.completed":
                    break

    if not content_acc.strip():
        raise RuntimeError("Empty chat content")
    return content_acc
```

---

## 4) 前端代码入口（Vue + Element Plus）

### 4.1 前端 API 封装

- 统一出口：`content-creation-frontend/src/api/index.ts`
  - `hotspotApi.getHotspots()` → `GET /hotspots`（最终请求到 `/api/hotspots`）
  - `hotspotApi.getHotspotDetail(title)` → `POST /hotspots/detail`（超时提升到 10 分钟）

前端请求基地址由 `content-creation-frontend/src/utils/request.ts` 决定：

- `baseURL: import.meta.env.VITE_APP_API_BASE_URL || '/api'`

所以其它项目复用时：

- **开发环境**可保持默认 `/api`，由 Vite proxy/Nginx 反代到后端
- **生产环境**可设置 `VITE_APP_API_BASE_URL="https://your-domain/api"`

### 4.2 页面怎么触发“热点详情策略”

当前项目用的是“路由 query 驱动策略面板”的方式：

- 侧边栏点击热点 → `router.replace({ name: 'InspirationInput', query: { ...route.query, hotspot: title } })`
  - 位置：`content-creation-frontend/src/components/layout/FigmaSidebar.vue`
- 页面监听 `route.query.hotspot` → 自动请求详情：
  - 位置：`content-creation-frontend/src/views/InspirationInput.vue`
  - 当 `hotspot` 为空时关闭策略面板；不为空时请求 `hotspotApi.getHotspotDetail(title)`
- 详情结果可“应用到输入框”，用于后续脚本生成：
  - `InspirationInput.vue` 内 `apply_strategy()` 会把策略拼成 Markdown 写入 `inspiration`

此外还有一个独立详情组件（如果你不想把逻辑耦合在创意页里，可以直接复用它）：

- `content-creation-frontend/src/components/hotspot/HotspotDetail.vue`

---

## 5) 调试与验证 Demo（推荐其它项目也保留）

### 5.1 后端 curl

获取热点列表：

```bash
curl "http://localhost:8000/api/hotspots"
```

获取热点详情（POST）：

```bash
curl -X POST "http://localhost:8000/api/hotspots/detail" \
  -H "Content-Type: application/json" \
  -d '{"title":"这里换成你要分析的热点标题"}'
```

获取热点详情（GET，调试更方便）：

```bash
curl "http://localhost:8000/api/hotspots/detail?title=$(python -c 'import urllib.parse; print(urllib.parse.quote(\"热点标题\"))')"
```

### 5.2 前端验证（页面交互）

1. 打开“创意输入页”（本项目：`InspirationInput.vue` 对应路由名 `InspirationInput` / 路径 `/start`）
2. 在侧边栏热点列表点一条 → URL 会出现 `?hotspot=...`
3. 右侧策略面板出现并自动加载详情
4. 点击“应用此策略”后，主输入框会被填入策略 Markdown

---

## 6) 复用注意事项（其它项目常见坑）

- **配置没齐时的表现**：
  - 后端会提示 `COZE_API_KEY/COZE_BOT_ID 必须设置`，并返回 503/502/500（视具体错误）
- **工作流 ID 命名坑**：
  - 当前代码读取 `COZE_WORKFLOW_ID`；如果你只配了 `COZE_AGENT_ID`，热点列表可能永远回源失败
- **超时**：
  - 详情接口可能很慢，前端已把超时提升到 `600_000ms`；其它项目照抄这个超时设置
- **缓存表**：
  - 需要数据库建表包含 `hotspot_snapshots`（本项目启动 `create_tables()` 会建）
  - 其它项目如果没有自动建表逻辑，记得做迁移/建表

