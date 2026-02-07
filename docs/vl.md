## Qwen3-VL-Plus：视频解析（Video Understanding）用法沉淀

本文档沉淀 **`qwen3-vl-plus`** 在 DashScope「OpenAI 兼容接口」下的视频解析用法，包含：

- **配置（环境变量 / base_url / model）**
- **调用方式（HTTP / Python httpx / curl）**
- **输入形式**：视频文件 URL（`video_url`）/ 帧列表（`video`）
- **关键参数**：`fps`、（可选）`enable_thinking` 等
- **常见坑**：公网可访问 URL、超时、体积/时长、私有 OSS 等

> 本项目现有 `src/services/qwen_vl_service.py` 主要实现了 `image_url`（图片/多图）解析；视频解析需要按本文的 `video_url` / `video` 输入结构调用。

---

## 1. 配置（环境变量 / Settings）

### 1.1 必填：API Key

DashScope（Model Studio）OpenAI 兼容接口使用：

```bash
DASHSCOPE_API_KEY="sk-xxx"
```

本项目 Settings 对应：`settings.DASHSCOPE_API_KEY`

---

### 1.2 base_url（按区域）

OpenAI 兼容接口 base_url（文档更新时间：2026-01）：

- **Beijing（中国内地）**：`https://dashscope.aliyuncs.com/compatible-mode/v1`
- **International（新加坡等）**：`https://dashscope-intl.aliyuncs.com/compatible-mode/v1`
- **US（Virginia）**：`https://dashscope-us.aliyuncs.com/compatible-mode/v1`

本项目 Settings 对应：`settings.QWEN_BASE_URL`（默认指向北京）。

---

### 1.3 model（推荐）

模型名建议使用稳定/快照版本（更适合视频理解）：

- `qwen3-vl-plus`（通用）
- `qwen3-vl-plus-2025-12-19`（本项目当前使用的快照名，见 `QwenVLService.model`）

---

### 1.4 超时建议

视频理解往往比图片慢，建议 **HTTP 客户端超时 >= 60s**（按视频长度与 `fps` 调整，必要时 120-300s）。

---

## 2. 输入形式与参数说明

### 2.1 形式 A：直接传视频文件（`video_url`）

在 OpenAI 兼容 `chat/completions` 的 `messages[].content[]` 中：

- **type**：`"video_url"`
- **video_url.url**：视频 URL（HTTP(S) 可访问）
- **fps**：抽帧频率控制

`fps` 含义（官方描述）：

- **一帧间隔**为 \(1 / fps\) 秒
- 取值范围 **[0.1, 10]**，默认 **2.0**
- **运动快**：适当调高 `fps`（更多帧，更慢更贵）
- **长视频/静态**：调低 `fps`（更快更省）

示例结构（核心片段）：

```json
{
  "role": "user",
  "content": [
    {
      "type": "video_url",
      "video_url": { "url": "https://example.com/test.mp4" },
      "fps": 2
    },
    { "type": "text", "text": "请总结视频内容，并给出关键事件时间轴（HH:mm:ss）。" }
  ]
}
```

---

### 2.2 形式 B：传「抽帧图片列表」（`video`）

当你已经把视频转成帧图（或只想选关键帧）时，可传 **图片列表**：

- **type**：`"video"`
- **video**：帧图片 URL/Data URL 列表
- **fps**：告诉模型这些帧的时间间隔（同样是 \(1 / fps\) 秒）

示例结构：

```json
{
  "role": "user",
  "content": [
    {
      "type": "video",
      "video": [
        "https://example.com/frame001.jpg",
        "https://example.com/frame002.jpg",
        "https://example.com/frame003.jpg"
      ],
      "fps": 1
    },
    { "type": "text", "text": "描述视频发生了什么，并按时间顺序输出。" }
  ]
}
```

---

### 2.3 关于 `max_frames`

官方说明：`max_frames` 只对 **DashScope SDK** 生效；使用 OpenAI 兼容 HTTP/SDK 时，一般只依赖 `fps` 控制抽帧密度。

---

### 2.4 （可选）thinking 模式

`qwen3-vl-plus` 支持混合推理（thinking）：

- `enable_thinking`: `true/false`（默认 `false`）
- `thinking_budget`: 限制思考 token 数（默认可很大；建议按需限制）

在 OpenAI Python SDK 中通常通过 `extra_body` 传递；如果你用 **HTTP 直调**，可以直接把这些字段放在请求 JSON 顶层（DashScope 会识别）。

---

## 3. OpenAI 兼容 HTTP：直接调用（最推荐写法）

### 3.1 curl：视频 URL（`video_url`）

```bash
curl -X POST "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions" \
  -H "Authorization: Bearer $DASHSCOPE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "qwen3-vl-plus",
    "messages": [
      {
        "role": "user",
        "content": [
          {
            "type": "video_url",
            "video_url": { "url": "https://example.com/test.mp4" },
            "fps": 2
          },
          {
            "type": "text",
            "text": "请用 JSON 输出：events[{start_time,end_time,event}]，时间格式 HH:mm:ss。"
          }
        ]
      }
    ],
    "temperature": 0.2,
    "max_tokens": 2048
  }'
```

---

### 3.2 Python（httpx）：视频 URL（`video_url`）

```python
from __future__ import annotations

from typing import Any, Dict, Optional

import httpx


async def qwen_vl_video_understand(
    *,
    api_key: str,
    base_url: str,
    model: str,
    video_url: str,
    prompt: str,
    fps: float = 2.0,
    temperature: float = 0.2,
    max_tokens: int = 2048,
    timeout_seconds: float = 120.0,
    enable_thinking: Optional[bool] = None,
    thinking_budget: Optional[int] = None,
) -> str:
    """调用 qwen3-vl-plus 解析视频并返回文本结果。

    Args:
        api_key: DASHSCOPE_API_KEY
        base_url: https://dashscope.aliyuncs.com/compatible-mode/v1（或 intl/us）
        model: qwen3-vl-plus 或快照版本
        video_url: 可公网访问的视频 URL（mp4 等）
        prompt: 任务指令
        fps: 抽帧频率（间隔 1/fps 秒）
        temperature: 生成温度
        max_tokens: 输出 token 上限
        timeout_seconds: httpx 超时
        enable_thinking: 是否开启 thinking（默认 None 表示不传）
        thinking_budget: thinking token 限制（默认 None 表示不传）

    Returns:
        模型返回的 message.content 字符串。
    """
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}

    body: Dict[str, Any] = {
        "model": model,
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "video_url", "video_url": {"url": video_url}, "fps": fps},
                    {"type": "text", "text": prompt},
                ],
            }
        ],
        "temperature": temperature,
        "max_tokens": max_tokens,
    }

    if enable_thinking is not None:
        body["enable_thinking"] = enable_thinking
    if thinking_budget is not None:
        body["thinking_budget"] = thinking_budget

    async with httpx.AsyncClient(timeout=timeout_seconds) as client:
        resp = await client.post(f"{base_url.rstrip('/')}/chat/completions", headers=headers, json=body)
        resp.raise_for_status()
        payload = resp.json()
        return payload["choices"][0]["message"]["content"]
```

---

## 4. 与本项目代码的衔接建议

本项目的 `QwenVLService` 当前只构造了 `image_url`：

- 单图：`parse_file_content(file_url, prompt)`
- 多图：`parse_multiple_images(file_urls)`

如果你要在本项目里复用“视频解析”，推荐新增一个方法（伪代码，仅说明结构）：

```python
async def parse_video_content(self, video_url: str, prompt: str, fps: float = 2.0) -> str:
    payload = {
        "model": self.model,
        "messages": [{
            "role": "user",
            "content": [
                {"type": "video_url", "video_url": {"url": video_url}, "fps": fps},
                {"type": "text", "text": prompt},
            ],
        }],
        "max_tokens": 2048,
        "temperature": 0.2,
    }
    # POST {base_url}/chat/completions
```

---

## 5. 常见坑 / 排查

- **必须可访问的 URL**：`video_url.url` 必须是模型服务端可直接拉取的 HTTP(S) 地址。
  - 如果你用 OSS 私有桶/签名 URL，确保签名在模型拉取期间有效。
- **超时**：视频理解更慢，HTTP 超时要加大（建议 120s 起）。
- **成本与速度**：`fps` 越大抽帧越密、越慢越贵；先用 `fps=1~2` 验证效果。
- **内容过长**：输出建议让模型按 JSON 输出，并限制 `max_tokens`；必要时用 `stream=true`（SSE）避免网关超时。

---

## 6. 参考

- `Alibaba Cloud Model Studio: Visual understanding (Qwen-VL)`（包含 `video_url` / `video` 示例，2026-01 更新）：`https://www.alibabacloud.com/help/en/model-studio/vision`
- `OpenAI compatible - Vision`（base_url/模型列表，2026-01 更新）：`https://www.alibabacloud.com/help/en/model-studio/qwen-vl-compatible-with-openai`

