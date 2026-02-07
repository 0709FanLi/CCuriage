## Medeo 接入全套逻辑与配置（可完整迁移到其它项目）

本文将 **Medeo 所有接口**在本项目中的一整套使用逻辑（recipes → 参考图/素材 → 视频生成 → 渲染成片 → 状态回写）以及**所需配置**整理成可迁移文档。

> 安全原则：**Medeo API Key 只能放后端**。前端只调用你自己的后端代理接口，禁止把 `MEDEO_API_KEY` 下发给浏览器。

---

## 0. 统一约定（强烈推荐按本项目做法迁移）

### 0.1 你需要迁移的能力（高层）

1. **Recipes**：拉取可用模板列表（Public 接口，无需 Key）
2. **上传参考图/视频素材**：先上传到你自己的 OSS（或任意可公网访问的存储），拿到 URL
3. **Medeo Media 创建**：把 URL 交给 `medias:create_from_url` → 轮询 job → 拿到 `media_ids`
4. **发起视频生成**：`create_video_jobs:initiate_video_creation`（携带 prompt/settings/media_ids）→ 得到 `chat_session_id`
5. **轮询生成状态**：`chat_sessions/{id}/last_task_status` → 得到 `video_draft_op_record_id`
6. **触发渲染**：`render_video_jobs` 创建渲染任务
7. **轮询渲染结果**：`render_video_jobs` 查询状态与 `result.url`
8. **（可选但建议）写回快照**：把关键状态写入本地 DB，支持刷新/项目列表恢复

### 0.2 Medeo 官方基地址与鉴权

- **Medeo API Base URL**：`https://api.prd.medeo.app`
- **鉴权 Header**（大多数接口需要）：
  - `X-API-KEY: <MEDEO_API_KEY>`
- **Public Endpoint**：
  - `GET /api/v2/recipes` 不需要 Key（但本项目仍通过后端代转发）

---

## 1) recipes 接口与返回（含“如何拼出封面/示例视频 URL”）

### 1.1 Medeo 官方接口（Public）

- **GET** `https://api.prd.medeo.app/api/v2/recipes`
- Query：
  - `limit`：1-100
  - `order`：`asc` / `desc`
  - `starting_after` / `ending_before`：游标分页（如需）

返回示例（官方文档结构）：

```json
{
  "has_more": true,
  "next_cursor": "recipe_01HQ...",
  "list": [
    {
      "id": "recipe_01HQ...",
      "name": "Promotional Video",
      "description": "...",
      "thumb_storage_key": "recipes/promo_thumb.jpg",
      "video_storage_key": "recipes/promo_sample.mp4",
      "user_prompt": "I want to create a promotional video about...",
      "video_settings": {
        "aspect_ratio": "16:9",
        "duration_ms": 30000,
        "asset_sources": ["ai_images", "stock_videos"]
      },
      "seq_num": 1,
      "is_new": true,
      "label": "Popular",
      "status": "published"
    }
  ]
}
```

### 1.2 本项目后端代理接口（推荐其它项目照抄）

> 目的：避免前端跨域/依赖 Medeo 域名；统一返回格式；后续若换 Medeo 环境也只改后端。

- **GET** `/api/medeo/recipes`
- Query：同 Medeo（`limit/order`）
- 返回外层统一为：

```json
{ "code": 200, "message": "success", "data": { "has_more": false, "next_cursor": null, "list": [] } }
```

后端实现位置：

- `content-creation-backend/src/api/routers/medeo.py`（`GET /recipes`）
- `content-creation-backend/src/services/medeo_service.py`（`list_recipes()`）

### 1.3 如何把 `*_storage_key` 变成可访问 URL

Medeo recipes 返回的是对象 key（`thumb_storage_key` / `video_storage_key` 等），你需要拼接 **Medeo OSS Base URL**：

- Medeo OSS Base URL（本项目默认）：`https://oss.prd.medeo.app/`

例如：

- `thumb_url = https://oss.prd.medeo.app/ + thumb_storage_key`
- `video_url = https://oss.prd.medeo.app/ + video_storage_key`

前端示例（本项目做法）在：

- `content-creation-frontend/src/views/MedeoStartView.vue`（`normalize_recipe()`）

---

## 2) 上传参考图/素材逻辑与接口（“先上 OSS，再转 Medeo media_ids”）

Medeo 的 `medias:create_from_url` **不接收本地文件**，它需要一个**可公网访问的 URL**。因此推荐统一流程：

1. 前端选择图片/视频文件
2. 上传到你自己的存储（OSS/MinIO/S3 等）→ 得到 URL
3. 后端用 URL 调用 Medeo `medias:create_from_url` → 返回 `job_id`
4. 轮询 `medias:create_medias_job` → 得到 `media_ids`
5. 把 `media_ids` 填入后续 “视频生成 initiate” 的 payload

### 2.1 本项目：上传素材到 OSS（后端）

- **POST** `/api/files/upload-assets`
- **认证**：`Authorization: Bearer <token>`
- **表单字段**：`files`（复数，最多 5 个）
- **支持类型**：
  - 图片：`jpeg/jpg/png/webp/gif`
  - 视频：`mp4/webm/quicktime/mov`
- **返回**：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "files": [
      {
        "filename": "a.png",
        "url": "https://<your-oss>/<object_key>",
        "size": 12345,
        "content_type": "image/png"
      }
    ],
    "count": 1
  }
}
```

代码位置：

- `content-creation-backend/src/api/routers/files.py`（`POST /upload-assets`）
- 上传实现复用本项目 `OSSService`（见 `content-creation-backend/src/services/oss_service.py`）
  - category 固定为：`medeo_assets`

### 2.2 Medeo：从 URL 创建 media（异步）

#### A) 发起创建

- **POST** `https://api.prd.medeo.app/api/v2/medias:create_from_url`
- Header：
  - `X-API-KEY: <MEDEO_API_KEY>`
  - `Content-Type: application/json`
- Body：

```json
{ "url": "https://public-host/path/to/asset.png" }
```

返回示例（官方）：

```json
{ "id": "job_01HQ...", "state": "initial", "media_ids": [""] }
```

#### B) 轮询 job 状态拿 `media_ids`

- **GET** `https://api.prd.medeo.app/api/v2/medias:create_medias_job?job_id=<job_id>`
- Header：`X-API-KEY: <MEDEO_API_KEY>`
- 返回示例（官方）：

```json
{ "id": "job_01HQ...", "state": "completed", "media_ids": ["media_01...", "media_02..."] }
```

> 判定逻辑：`state === "completed"` 且 `media_ids` 非空才算成功；`state === "failed"` 直接失败；其他状态继续轮询。

### 2.3 本项目：Medeo media 创建的后端代理接口（推荐迁移）

> 目的：前端永远只找你自己的后端，且 **Key 不出后端**。

- **POST** `/api/medeo/medias:create_from_url`
  - Body：`{ "url": "...", "project_id": "optional" }`
- **GET** `/api/medeo/medias:create_medias_job?job_id=...`

代码位置：

- `content-creation-backend/src/api/routers/medeo.py`
- `content-creation-backend/src/services/medeo_service.py`

### 2.4 前端参考实现（本项目已实现，可迁移）

本项目前端在 `MedeoStartView.vue` 实现了完整素材链路：

1. `POST /api/files/upload-assets` 上传文件 → 拿到 URL
2. `POST /api/medeo/medias:create_from_url` → 拿到 `job_id`
3. 轮询 `GET /api/medeo/medias:create_medias_job`（最多 120s）→ 拿到 `media_ids`
4. 将所有素材 `media_ids` 合并为 `mediaIds[]`，用于后续 initiate

位置：

- `content-creation-frontend/src/views/MedeoStartView.vue`

---

## 3) Medeo 视频生成返回逻辑（参数使用 + 状态机 + 成片 URL）

### 3.1 发起生成：Initiate Video Creation

Medeo 官方接口：

- **POST** `https://api.prd.medeo.app/api/v2/create_video_jobs:initiate_video_creation`
- Header：`X-API-KEY: <MEDEO_API_KEY>`
- Body（核心字段）：
  - `media_ids`：可选（你通过第 2 部分拿到的 `media_ids`）
  - `message`：必填（prompt）
  - `settings`：必填（时长、比例、风格、音色、recipe 等）

官方示例（已在 `docs/medeo/api-medeo.md` 给出）：

```json
{
  "media_ids": ["media_01...", "media_02..."],
  "message": {
    "sender_id": "xxx",
    "content": [
      { "text": { "type": "text", "text": "Create a 30-second promotional video ..." } }
    ]
  },
  "settings": {
    "voice_id": "voice_sarah_en",
    "duration_ms": 30000,
    "aspect_ratio": "16:9",
    "video_style_id": "style_modern",
    "asset_sources": ["ai_images", "my_uploaded_assets", "stock_videos"],
    "recipe_id": "recipe_promo"
  }
}
```

返回（官方）：

```json
{
  "project_id": "proj_01...",
  "video_draft_id": "vdft_01...",
  "chat_session_id": "csess_01..."
}
```

### 3.2 本项目的“发起生成”后端代理（推荐迁移）

本项目没有把 `initiate_video_creation` 直接暴露给前端，而是做了“更适合业务的封装”：

- **POST** `/api/medeo/projects/initiate`

它会：

1. 先创建本系统的 `Project`（`generationMode="medeo"`）
2. 调用 Medeo `initiate_video_creation`
3. 把返回的 `medeo_project_id/video_draft_id/chat_session_id` 存到数据库表 `medeo_projects`

请求体（前端使用结构）：

```json
{
  "prompt": "用户输入的 prompt",
  "settings": {
    "duration_ms": 30000,
    "aspect_ratio": "16:9",
    "recipe_id": "recipe_xxx",
    "voice_id": "voice_xxx",
    "video_style_id": "style_xxx",
    "asset_sources": ["ai_images", "my_uploaded_assets"]
  },
  "media_ids": ["media_01...", "media_02..."]
}
```

返回体（内层 data）：

```json
{
  "project_id": 123,
  "medeo_project_id": "proj_01...",
  "video_draft_id": "vdft_01...",
  "chat_session_id": "csess_01..."
}
```

后端实现位置：

- `content-creation-backend/src/api/routers/medeo.py`（`POST /projects/initiate`）
- `content-creation-backend/src/models/tables/medeo_project.py`（映射表）

### 3.3 轮询生成状态：拿到 `video_draft_op_record_id`

Medeo 官方接口：

- **GET** `https://api.prd.medeo.app/api/v2/chat_sessions/{chat_session_id}/last_task_status`
- 返回示例：

```json
{ "status": "completed", "video_draft_op_record_id": "op_01..." }
```

本项目后端代理接口：

- **GET** `/api/medeo/chat-sessions/{chat_session_id}/last-task-status`
- 返回（内层 data）：

```json
{ "status": "completed", "video_draft_op_record_id": "op_01..." }
```

> 实战经验：这里需要轮询，直到拿到 `video_draft_op_record_id` 才能进入渲染阶段。

### 3.4 渲染成片：Create Render Video Job

Medeo 官方接口：

- **POST** `https://api.prd.medeo.app/api/v2/render_video_jobs`
- Body：`{ "video_draft_op_record_id": "op_01..." }`

本项目后端代理：

- **POST** `/api/medeo/render-video-jobs`
  - Body：`{ "video_draft_op_record_id": "op_01..." }`

### 3.5 轮询渲染结果：Query Render Video Job（拿最终视频 URL）

Medeo 官方接口：

- **GET** `https://api.prd.medeo.app/api/v2/render_video_jobs?video_draft_op_record_id=op_01...`

返回（Medeo 文档里通常为）：

- `status`：`running/completed/failed`
- `result.url`：渲染后的视频对象 key 或 URL（取决于返回）

本项目后端代理做了一个关键兼容：补 `full_url`

- **GET** `/api/medeo/render-video-jobs?video_draft_op_record_id=op_01...`
- 若 `result.url` 是 Medeo OSS path，会额外返回：
  - `result.full_url = <MEDEO_OSS_BASE_URL>/<result.url>`

在前端展示时优先用 `full_url`。

### 3.6 本项目的完整状态机（前端自动完成）

本项目预览页（`MedeoPreviewView.vue`）实现了：

1. 进入页面先读取快照（DB）：
   - `GET /api/medeo/projects/{projectId}`
2. 如果已有 `render_full_url`，直接播放；否则进入轮询：
3. 轮询生成：
   - `GET /api/medeo/chat-sessions/{chat_session_id}/last-task-status`（每 2s）
   - 一旦拿到 `video_draft_op_record_id`，写回 DB：
     - `PATCH /api/medeo/projects/{projectId}`
4. 创建渲染任务：
   - `POST /api/medeo/render-video-jobs`
5. 轮询渲染：
   - `GET /api/medeo/render-video-jobs?video_draft_op_record_id=...`（每 2s）
   - `status === "completed"` 且 `result.full_url` 存在 → 播放成片并写回 DB
   - `status === "failed"` → 显示错误并允许重试

前端实现位置：

- `content-creation-frontend/src/views/MedeoPreviewView.vue`

---

## 4) 使用到 Medeo 的配置（后端 / 前端）

### 4.1 后端环境变量（必须）

```bash
# 必填：Medeo API Key（只允许后端使用）
MEDEO_API_KEY="your_medeo_api_key"

# 选填：Medeo API Base URL（默认 https://api.prd.medeo.app）
MEDEO_BASE_URL="https://api.prd.medeo.app"

# 选填：Medeo OSS Base URL（用于把 result.url 或 recipe storage_key 拼成可访问 URL）
MEDEO_OSS_BASE_URL="https://oss.prd.medeo.app"
```

对应后端 settings 字段：

- `medeo_api_key`
- `medeo_base_url`
- `medeo_oss_base_url`

位置：`content-creation-backend/src/config/settings.py`

### 4.2 后端文件上传（参考图/素材）依赖的 OSS 配置（必须）

因为第 2 部分“上传素材”依赖你自己的 OSS（本项目 `OSSService`），所以你还需要：

```bash
OSS_ACCESS_KEY_ID="your_oss_access_key_id"
OSS_ACCESS_KEY_SECRET="your_oss_access_key_secret"
OSS_ENDPOINT="https://oss-cn-xxx.aliyuncs.com"
OSS_BUCKET_NAME="your_bucket"
OSS_PUBLIC_READ="true"
```

> 如果你不想用 OSS，也可以换 MinIO/S3，但要保证“上传后得到一个可公网访问 URL”，供 Medeo `create_from_url` 使用。

### 4.3 前端配置（可选）

前端请求后端的 baseURL：

```bash
VITE_APP_API_BASE_URL="/api"
```

生产环境可改为：

```bash
VITE_APP_API_BASE_URL="https://your-domain/api"
```

位置：`content-creation-frontend/src/utils/request.ts`

---

## 5) 迁移到其它项目的“文件/模块清单”（建议照抄）

如果你希望其它项目也具备同样能力，后端建议迁移（或按此结构重写）：

- `src/services/medeo_service.py`（Medeo 代理封装；注意 `trust_env=False` 避免代理导致 TLS EOF）
- `src/api/routers/medeo.py`（对前端暴露的业务接口：recipes / medias / initiate / status / render / snapshot）
- `src/models/schemas/medeo.py`（请求/响应 schema）
- `src/models/tables/medeo_project.py`（本地 DB 快照/映射表，可选但强烈建议）
- `src/api/routers/files.py` 中的 `POST /upload-assets`（把素材上传到你自己的 OSS，得到 URL）
- `src/main.py`：挂载 `medeo.router`（例如 `prefix="/api/medeo"`）

前端可迁移（仅供参考）：

- `content-creation-frontend/src/views/MedeoStartView.vue`（recipes + 上传素材 + create_from_url + initiate）
- `content-creation-frontend/src/views/MedeoPreviewView.vue`（自动轮询 + 自动渲染 + 播放）
- `content-creation-frontend/src/api/index.ts` 中的 `medeoApi` 封装

---

## 6) 最小端到端 Demo（只用你自己的后端接口）

> 以下 Demo 体现“其它项目推荐用法”：前端/脚本只请求你自己的后端，Medeo Key 永不暴露。

1) 拉 recipes：

```bash
curl -H "Authorization: Bearer <TOKEN>" \
  "http://localhost:8000/api/medeo/recipes?limit=20&order=desc"
```

2) 上传素材（得到 URL）：

```bash
curl -X POST -H "Authorization: Bearer <TOKEN>" \
  -F "files=@/path/to/a.png" \
  -F "files=@/path/to/b.mp4" \
  "http://localhost:8000/api/files/upload-assets"
```

3) 逐个 URL 转 Medeo media（示例仅展示一次；实际对每个 url 调用）：

```bash
curl -X POST -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d '{"url":"https://public-host/path/to/a.png"}' \
  "http://localhost:8000/api/medeo/medias:create_from_url"
```

轮询 job：

```bash
curl -H "Authorization: Bearer <TOKEN>" \
  "http://localhost:8000/api/medeo/medias:create_medias_job?job_id=job_01..."
```

4) 发起项目生成：

```bash
curl -X POST -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d '{
    "prompt": "Create a 30-second promotional video...",
    "settings": { "duration_ms": 30000, "aspect_ratio": "16:9", "video_style_id": "style_modern" },
    "media_ids": ["media_01..."]
  }' \
  "http://localhost:8000/api/medeo/projects/initiate"
```

5) 轮询生成状态（直到拿到 op_record_id）：

```bash
curl -H "Authorization: Bearer <TOKEN>" \
  "http://localhost:8000/api/medeo/chat-sessions/csess_01.../last-task-status"
```

6) 创建渲染任务：

```bash
curl -X POST -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d '{"video_draft_op_record_id":"op_01..."}' \
  "http://localhost:8000/api/medeo/render-video-jobs"
```

7) 轮询渲染直到拿到 `result.full_url`：

```bash
curl -H "Authorization: Bearer <TOKEN>" \
  "http://localhost:8000/api/medeo/render-video-jobs?video_draft_op_record_id=op_01..."
```

---

## 7) 后端代理接口清单（逐条：请求/响应示例，含 code/message/data 外层）

> 统一约定：除 `/api/medeo/recipes` 外，其它接口都需要登录态（`Authorization: Bearer <TOKEN>`）。
>
> 注意：以下示例只展示**成功响应**的结构；失败时 FastAPI 会返回标准错误（通常为 HTTP 4xx/5xx + `detail`）。

### 7.1 接口总表

| 能力 | 方法 | 路径 | 认证 | 说明 |
|---|---|---|---|---|
| 获取 recipes | GET | `/api/medeo/recipes` | ✅ | 后端代转发 Medeo Public recipes |
| 上传素材（参考图/视频） | POST | `/api/files/upload-assets` | ✅ | 先上传到你自己的 OSS，得到可公网访问 URL |
| URL → Medeo media（创建 job） | POST | `/api/medeo/medias:create_from_url` | ✅ | 输入 URL，返回 job_id/state |
| 轮询 media job | GET | `/api/medeo/medias:create_medias_job?job_id=...` | ✅ | state=completed 后拿 media_ids |
| 发起项目生成（initiate） | POST | `/api/medeo/projects/initiate` | ✅ | 创建本地 project + 发起 Medeo 生成 |
| 读取项目快照 | GET | `/api/medeo/projects/{projectId}` | ✅ | DB 恢复用：chat_session/op_record/render_url 等 |
| 回写项目快照 | PATCH | `/api/medeo/projects/{projectId}` | ✅ | 把轮询到的关键字段写回 DB |
| 轮询生成状态 | GET | `/api/medeo/chat-sessions/{chat_session_id}/last-task-status` | ✅ | 拿 op_record_id（用于渲染） |
| 触发渲染任务 | POST | `/api/medeo/render-video-jobs` | ✅ | 输入 op_record_id，创建渲染任务 |
| 轮询渲染任务 | GET | `/api/medeo/render-video-jobs?video_draft_op_record_id=...` | ✅ | status=completed 时返回 result.full_url |

### 7.2 GET `/api/medeo/recipes`

**Request**

- Query（可选）：`limit`（1-100）、`order`（asc/desc）

示例：

```http
GET /api/medeo/recipes?limit=20&order=desc
Authorization: Bearer <TOKEN>
```

**Response**

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "has_more": true,
    "next_cursor": "recipe_01HQ...",
    "list": [
      {
        "id": "recipe_01HQ...",
        "name": "Promotional Video",
        "description": "Create engaging promotional videos...",
        "thumb_storage_key": "recipes/promo_thumb.jpg",
        "video_storage_key": "recipes/promo_sample.mp4",
        "user_prompt": "I want to create a promotional video about...",
        "video_settings": { "aspect_ratio": "16:9", "duration_ms": 30000 },
        "seq_num": 1,
        "is_new": true,
        "label": "Popular",
        "status": "published"
      }
    ]
  }
}
```

### 7.3 POST `/api/files/upload-assets`

**Request**

- FormData：`files`（多文件，最多 5 个）

示例：

```http
POST /api/files/upload-assets
Authorization: Bearer <TOKEN>
Content-Type: multipart/form-data
```

**Response**

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "files": [
      {
        "filename": "a.png",
        "url": "https://<your-oss>/medeo_assets/2026/01/28/xxxx_a.png",
        "size": 12345,
        "content_type": "image/png"
      }
    ],
    "count": 1
  }
}
```

### 7.4 POST `/api/medeo/medias:create_from_url`

**Request**

```json
{
  "url": "https://<your-oss>/medeo_assets/....png",
  "project_id": "optional_medeo_project_id"
}
```

**Response**

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "id": "job_01HQXYZ...",
    "state": "initial",
    "media_ids": null
  }
}
```

### 7.5 GET `/api/medeo/medias:create_medias_job?job_id=...`

**Request**

```http
GET /api/medeo/medias:create_medias_job?job_id=job_01HQXYZ...
Authorization: Bearer <TOKEN>
```

**Response（completed）**

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "id": "job_01HQXYZ...",
    "state": "completed",
    "media_ids": ["media_01HQ...", "media_02HQ..."]
  }
}
```

### 7.6 POST `/api/medeo/projects/initiate`

**Request**

```json
{
  "prompt": "Create a 30-second promotional video...",
  "settings": {
    "duration_ms": 30000,
    "aspect_ratio": "16:9",
    "recipe_id": "recipe_01HQ...",
    "voice_id": "voice_default",
    "video_style_id": "style_modern",
    "asset_sources": ["ai_images", "my_uploaded_assets"]
  },
  "media_ids": ["media_01HQ..."]
}
```

**Response**

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "project_id": 123,
    "medeo_project_id": "proj_01HQ...",
    "video_draft_id": "vdft_01HQ...",
    "chat_session_id": "csess_01HQ..."
  }
}
```

### 7.7 GET `/api/medeo/projects/{projectId}`

**Request**

```http
GET /api/medeo/projects/123
Authorization: Bearer <TOKEN>
```

**Response**

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "project_id": 123,
    "chat_session_id": "csess_01HQ...",
    "video_draft_id": "vdft_01HQ...",
    "video_draft_op_record_id": "op_01HQ...",
    "last_task_status": "completed",
    "render_status": "completed",
    "render_url": "renders/xxx.mp4",
    "render_full_url": "https://oss.prd.medeo.app/renders/xxx.mp4",
    "render_metadata": { "duration_ms": 30000 },
    "last_error": null
  }
}
```

### 7.8 PATCH `/api/medeo/projects/{projectId}`

**Request**（全部字段可选，按需写回）

```json
{
  "video_draft_op_record_id": "op_01HQ...",
  "last_task_status": "completed",
  "render_status": "completed",
  "render_url": "renders/xxx.mp4",
  "render_metadata": { "duration_ms": 30000 },
  "last_error": null
}
```

**Response**

```json
{
  "code": 200,
  "message": "success",
  "data": { "project_id": 123 }
}
```

### 7.9 GET `/api/medeo/chat-sessions/{chat_session_id}/last-task-status`

**Request**

```http
GET /api/medeo/chat-sessions/csess_01HQ.../last-task-status
Authorization: Bearer <TOKEN>
```

**Response**

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "status": "completed",
    "video_draft_op_record_id": "op_01HQ..."
  }
}
```

### 7.10 POST `/api/medeo/render-video-jobs`

**Request**

```json
{ "video_draft_op_record_id": "op_01HQ..." }
```

**Response**

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "video_draft_op_record_id": "op_01HQ...",
    "status": "started",
    "result": null
  }
}
```

### 7.11 GET `/api/medeo/render-video-jobs?video_draft_op_record_id=...`

**Request**

```http
GET /api/medeo/render-video-jobs?video_draft_op_record_id=op_01HQ...
Authorization: Bearer <TOKEN>
```

**Response（completed）**

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "video_draft_op_record_id": "op_01HQ...",
    "status": "completed",
    "result": {
      "url": "renders/xxx.mp4",
      "full_url": "https://oss.prd.medeo.app/renders/xxx.mp4",
      "metadata": { "duration_ms": 30000 }
    }
  }
}
```

