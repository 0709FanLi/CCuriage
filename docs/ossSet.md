## OSS 转存（后端）+ 上传（前端）配置与 Demo

本文档把“文件转存到阿里云 OSS”的**后端实现**、**前端上传 Demo**、以及**详细配置项**整理成一份可复用的模板，供其它项目直接复制使用。

> 重要：**不要把真实的 AccessKey/Secret 写进仓库**。本文所有示例均使用占位符。

---

## 1. 你需要准备什么

- **阿里云 OSS Bucket**（建议专用 bucket）
- **AccessKeyId / AccessKeySecret**
- **Endpoint**（例如：`https://oss-cn-shanghai.aliyuncs.com`）
- Bucket 访问策略（二选一）：
  - **公开读（Public Read）**：上传后 URL 可直接访问（简单，但更容易泄露）
  - **私有（Private）**：上传后需要**签名 URL**或走后端代理（更安全）

---

## 2. 环境变量（.env）配置（后端读取）

本项目的 OSS 封装读取以下环境变量（见：`content-creation-backend/src/services/oss_service.py`）：

```bash
# OSS 基础配置（建议只保留这一套键名，避免多套键名混用）
OSS_ACCESS_KEY_ID="your_access_key_id"
OSS_ACCESS_KEY_SECRET="your_access_key_secret"
OSS_ENDPOINT="https://oss-cn-shanghai.aliyuncs.com"
OSS_BUCKET_NAME="your_bucket_name"

# 可选：是否公开读（默认 true）
OSS_PUBLIC_READ="true"

# 可选：签名 URL 过期时间（默认 3600 秒）
OSS_URL_EXPIRE_SECONDS="3600"

# 可选：最大文件大小（默认 200MB）
OSS_MAX_FILE_SIZE="209715200"
```

> 说明：你仓库里也存在 `ALIYUN_OSS_*` 等键名，但**当前 `OSSService` 实际使用的是 `OSS_*`**。为了减少踩坑，建议其它项目统一沿用 `OSS_*`。

---

## 3. 后端：OSSService（可直接复用）

### 3.1 服务封装位置

- 现有实现：`content-creation-backend/src/services/oss_service.py`
- 关键能力：
  - `upload_file(...)`：把二进制流上传到 OSS，并返回 URL / object_key / size 等
  - `upload_from_url(...)`：从 URL 下载后再转存到 OSS
  - `get_file_url(...)`：根据 public/private 返回公共 URL 或签名 URL

### 3.2 关键代码（核心上传逻辑）

下面代码与你当前项目实现一致（删去无关部分，仅保留核心结构，便于复制到其它项目）：

```python
import os
import uuid
from datetime import datetime
from io import BytesIO
from typing import Any, BinaryIO, Dict, Optional
from urllib.parse import quote

import oss2


class OSSService:
    def __init__(self) -> None:
        self.access_key_id = os.getenv("OSS_ACCESS_KEY_ID", "")
        self.access_key_secret = os.getenv("OSS_ACCESS_KEY_SECRET", "")
        self.endpoint = os.getenv("OSS_ENDPOINT", "https://oss-cn-shanghai.aliyuncs.com")
        self.bucket_name = os.getenv("OSS_BUCKET_NAME", "")

        self.public_read = os.getenv("OSS_PUBLIC_READ", "true").lower() == "true"
        self.url_expire_seconds = int(os.getenv("OSS_URL_EXPIRE_SECONDS", "3600"))
        self.max_file_size = int(os.getenv("OSS_MAX_FILE_SIZE", str(200 * 1024 * 1024)))

        self._is_configured = bool(self.access_key_id and self.access_key_secret and self.bucket_name)

        self.auth: Optional[oss2.Auth] = None
        self.bucket: Optional[oss2.Bucket] = None
        if self._is_configured:
            self.auth = oss2.Auth(self.access_key_id, self.access_key_secret)
            self.bucket = oss2.Bucket(self.auth, self.endpoint, self.bucket_name)

    def _ensure_configured(self) -> None:
        if not self._is_configured or not self.bucket:
            raise RuntimeError("OSS 未配置：请检查环境变量 OSS_*")

    def _generate_object_key(self, category: str, filename: str) -> str:
        unique_id = uuid.uuid4().hex[:8]
        name, ext = os.path.splitext(filename)
        safe_filename = f"{unique_id}_{name}{ext}"
        date_path = datetime.now().strftime("%Y/%m/%d")
        return f"{category}/{date_path}/{safe_filename}"

    def _get_public_url(self, object_key: str) -> str:
        endpoint_host = self.endpoint.replace("https://", "")
        return f"https://{self.bucket_name}.{endpoint_host}/{quote(object_key)}"

    def upload_file(
        self,
        file_data: BinaryIO,
        filename: str,
        category: str = "uploads",
        content_type: Optional[str] = None,
    ) -> Dict[str, Any]:
        self._ensure_configured()

        file_content = file_data.read()
        file_size = len(file_content)
        if file_size > self.max_file_size:
            raise RuntimeError(f"文件过大：{file_size} bytes")

        object_key = self._generate_object_key(category, filename)

        headers: Dict[str, str] = {}
        if content_type:
            headers["Content-Type"] = content_type

        result = self.bucket.put_object(object_key, file_content, headers=headers)

        url = self._get_public_url(object_key) if self.public_read else self.bucket.sign_url(
            "GET", object_key, self.url_expire_seconds
        )
        return {"object_key": object_key, "url": url, "size": file_size, "etag": result.etag}

    async def upload_from_url(self, url: str, filename: str, category: str = "images") -> Dict[str, Any]:
        import httpx

        async with httpx.AsyncClient(timeout=300.0) as client:
            response = await client.get(url)
            response.raise_for_status()
            file_stream = BytesIO(response.content)
            return self.upload_file(file_stream, filename, category, response.headers.get("Content-Type"))
```

---

## 4. 后端：FastAPI 路由（本项目已实现）

### 4.1 批量上传参考图并转存 OSS

- 路由文件：`content-creation-backend/src/api/routers/files.py`
- 接口：`POST /api/files/upload-reference-images`
- 认证：需要 `Authorization: Bearer <token>`
- 表单字段：`files`（**注意是复数**，支持多文件）
- 限制：最多 5 张，支持 `jpeg/jpg/png/webp`

#### 4.1.1 curl Demo

```bash
curl -X POST "http://localhost:8000/api/files/upload-reference-images" \
  -H "Authorization: Bearer <YOUR_TOKEN>" \
  -F "files=@/path/to/a.png" \
  -F "files=@/path/to/b.jpg"
```

成功返回示例（结构与你项目一致）：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "images": [
      {"filename": "a.png", "url": "https://<bucket>.<endpoint>/<object_key>", "size": 12345}
    ],
    "count": 1
  }
}
```

### 4.2 文件代理（解决 CORS / Range / 强制下载）

- 路由：`GET /api/files/proxy?url=...&download=false`
- 用途：
  - 解决浏览器跨域拉取 OSS 资源导致的 CORS 问题
  - 支持 `Range`（音视频预加载/拖动进度条常用）
  - `download=true` 时返回附件下载

示例：

```text
GET /api/files/proxy?url=https%3A%2F%2Fbucket.endpoint%2Fpath%2Fxxx.mp4&download=false
```

---

## 5. 前端：上传参考图 Demo（本项目已实现，Element Plus）

你的前端组件在这里：

- `content-creation-frontend/src/components/script-generation/ReferenceImageManager.vue`

关键点：

- `el-upload` 的 `name="files"` 必须与后端一致
- `action="/api/files/upload-reference-images"` 走 Vite 代理或同域部署
- Header 带 `Authorization: Bearer <token>`

核心片段（与你项目一致，便于复制）：

```vue
<el-upload
  :action="`/api/files/upload-reference-images`"
  :headers="{ Authorization: `Bearer ${localStorage.getItem('accessToken')}` }"
  name="files"
  :multiple="true"
  :show-file-list="false"
/>
```

上传成功后，你项目返回 `images[].url`，前端直接用 `<img :src="url" />` 即可展示。

---

## 6. OSS 控制台建议配置（避免踩坑）

### 6.1 Bucket 权限

- **更安全**：Private（私有） + 后端签名 URL / 代理下载
- **更省事**：Public Read（公开读）+ 直接 URL

> 本项目 `OSS_PUBLIC_READ=true` 时会拼出公共 URL（无需签名）。

### 6.2 CORS（如果你要浏览器直接访问 OSS 资源）

建议在 OSS Bucket 的 CORS 规则里：

- Allowed Origins：你的前端域名（开发可先 `http://localhost:3000` / `http://localhost:8001`）
- Allowed Methods：`GET`, `HEAD`, `PUT`, `POST`
- Allowed Headers：`*`
- Expose Headers：`ETag`, `Content-Range`, `Accept-Ranges`
- Max Age：`3600`

> 如果你不想配 CORS，可统一走 `GET /api/files/proxy`（代价是带宽走你服务器）。

---

## 7. 推荐扩展（可选）：直传 OSS（Signed PUT URL）

如果其它项目希望“前端直传 OSS”（更省后端带宽），通常做法是：

1. 前端请求后端：获取一个 **PUT 的签名 URL** + object_key
2. 前端用 `fetch(url, { method: 'PUT', body: file })` 直接上传到 OSS
3. 后端/前端记录 object_key，并根据 public/private 返回可访问 URL

后端示例（伪代码/模板，需自行落到路由里）：

```python
@router.post("/oss/presign-put")
async def presign_put(filename: str, content_type: str = "application/octet-stream"):
    object_key = oss_service._generate_object_key("uploads", filename)
    url = oss_service.bucket.sign_url("PUT", object_key, 600)
    public_url = oss_service._get_public_url(object_key)
    return {"object_key": object_key, "upload_url": url, "public_url": public_url}
```

前端示例：

```ts
const presign = await request.post('/files/oss/presign-put', { filename: file.name, content_type: file.type })
await fetch(presign.upload_url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
```

---

## 8. 安全提示（强烈建议）

- `.env` 里包含密钥时：
  - **不要提交到 git**
  - 生产环境用 CI/CD 或容器环境变量注入
- 对外返回 URL 时，尽量避免把 bucket 设为公开读；改为签名 URL 或代理接口。

