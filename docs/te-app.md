# Templated 模板列表页 + 嵌入编辑器实现指南

以下是一份完整的、详细的实现文档，帮助你构建一个**模板列表页**：通过 Templated API 调用获取用户的模板列表，用户选中一个模板后，跳转或嵌入到编辑页（加载该模板的嵌入式编辑器）。

这个实现基于 Templated 的官方 API 和嵌入编辑器功能（截至 2026 年初的最新文档）。核心流程：
1. 调用 API 获取模板列表。
2. 显示列表（带缩略图、名称等）。
3. 用户选中模板 → 生成特定模板的嵌入编辑器 URL → 在新页面或 iframe/embed 中打开。

## 1. 前提条件
- 你的网站/App 支持 HTTPS（生产环境必须）。
- 开发工具：任意前端框架（推荐 React/Vue/纯 HTML+JS），后端可选（如果需要服务端代理 API）。

## 2. 获取必要密钥和 ID
1. **API Key**（用于调用模板列表 API）：
   - 登录 https://app.templated.io/
   - 前往 **Settings > API Keys**（或左侧菜单 “API”）。
   - 创建一个新的 API Key（建议命名为 “Template List Access”）。
   - 复制 Key（格式如 `sk_xxxxxxxxxxxxxxxx`），**安全保存**，不要泄露。

2. **Embed Config ID**（用于嵌入编辑器）：
   - 前往 **Embed Setup** 页面（左侧菜单 “Embedded Editor” 或 https://app.templated.io/embed）。
   - 配置嵌入选项（域名、白标、权限等），保存后会生成 **Embed ID**（一串字符，如 `emb_xxxxxxxxxxxxxxxx`）。
   - 同时复制生成的 embed 代码（用于参考）。

3. **域名验证**（生产环境）：
   - 在 Embed Setup 中添加你的域名，并验证（DNS 或 HTML 文件验证）。
   - 开发测试：启用 “Allow development environment” 以支持 localhost。

## 3. API 调用：获取模板列表
**Endpoint**：`GET https://api.templated.io/v1/templates`

**认证**：Header 中添加 `Authorization: Bearer YOUR_API_KEY`

**查询参数**（可选）：
| 参数            | 类型     | 默认值 | 描述                          |
|-----------------|----------|--------|-------------------------------|
| `query`         | string   | -      | 按名称搜索模板                |
| `page`          | integer  | 0      | 分页（从 0 开始）             |
| `limit`         | integer  | 25     | 每页数量（最大建议 100）      |
| `width`/`height`| integer  | -      | 按尺寸过滤                    |
| `tags`          | string   | -      | 按标签过滤（逗号分隔）        |
| `externalId`    | string   | -      | 按外部 ID 过滤                |
| `includeLayers` | boolean  | false  | 是否包含层级数据（一般不需要）|
| `includePages`  | boolean  | false  | 是否包含页面数据              |

**响应示例**（数组，每个模板对象至少包含以下关键字段）：
```json
[
  {
    "id": "tpl_xxxxxxxxxxxxxxxx",          // 模板唯一 ID（关键！）
    "name": "我的海报模板",
    "width": 1080,
    "height": 1920,
    "thumbnailUrl": "https://cdn.templated.io/thumbnails/xxxx.png",  // 缩略图
    "createdAt": "2026-01-01T00:00:00Z",
    "updatedAt": "2026-01-15T00:00:00Z",
    "tags": ["marketing", "social"],
    // ... 其他字段（如 background、layers 如果请求了）
  },
  // 更多模板
]
```

**cURL 示例**：
```bash
curl -X GET "https://api.templated.io/v1/templates?limit=50&page=0&query=海报" \
  -H "Authorization: Bearer YOUR_API_KEY"
```

**注意**：
- API 调用会计入你的信用额。
- 如果模板很多，使用分页处理。
- 建议在后端代理这个 API（避免前端暴露 API Key），前端通过你的后端接口获取列表。

## 4. 前端实现：模板列表页
### 基本结构（推荐使用 React 示例，其他框架类似）
```jsx
import React, { useState, useEffect } from 'react';
是的，你已经设置了 Webhook 后，当用户在嵌入编辑器中点击**下载**（或渲染输出 JPG/PNG/PDF/MP4 等）时，Templated 会实时向你的 Webhook URL 发送一个 POST 请求，里面就包含用户下载的最终文件数据（通过临时链接）。

### Webhook 下载事件的核心 Payload
当事件是 **download** 时，payload 大致是这样的（JSON 格式）：
```json
{
  "action": "download",
  "templateId": "tpl_xxxxxxxxxxxx",
  "renderId": "rnd_yyyyyyyyyyyy",               // 渲染任务 ID（可选，用于追踪）
  "renderUrl": "https://cdn.templated.io/renders/xxxxxx.png",  // **关键！这就是用户下载的文件临时链接**
  "metadata": {                                 // 你之前在 embed URL 中传递的自定义数据
    "userId": "12345",
    // ... 其他你传的字段
  }
}
```

- **`renderUrl`**：这是用户下载的**最终渲染文件**的直接 CDN 链接（临时有效，通常几小时到几天）。
- 这个链接可以直接下载文件（支持图片、PDF、视频等格式）。
- **save 事件**不会带 renderUrl（因为保存只是存模板，不生成文件）。

### 如何拿到并处理下载数据（后端代码实现）
你的服务器收到 POST 请求后，**立即从 renderUrl 下载文件**，然后保存到自己的存储（如 AWS S3、阿里云 OSS、本地磁盘），或直接转发给用户/数据库记录。

#### 推荐做法
- 快速返回 **200 OK**（别阻塞）。
- 异步下载文件（避免超时）。
- 用 metadata 关联到具体用户。

#### Node.js/Express 示例（最常用）
```javascript
const express = require('express');
const fetch = require('node-fetch');  // 或用 axios
const fs = require('fs');
const path = require('path');
const app = express();
app.use(express.json());

app.post('/webhook/templated', async (req, res) => {
  const payload = req.body;

  console.log('收到事件:', payload.action);

  // 必须快速返回 200，防止重试
  res.status(200).send('OK');

  if (payload.action === 'download' && payload.renderUrl) {
    try {
      // 下载文件
      const response = await fetch(payload.renderUrl);
      if (!response.ok) throw new Error('下载失败');

      const buffer = await response.buffer();
      const fileExt = path.extname(payload.renderUrl) || '.png';  // 根据 URL 猜扩展名
      const fileName = `${payload.renderId || Date.now()}${fileExt}`;
      const savePath = path.join(__dirname, 'downloads', fileName);  // 保存到本地文件夹

      // 保存到本地（生产建议用云存储）
      fs.mkdirSync(path.dirname(savePath), { recursive: true });
      fs.writeFileSync(savePath, buffer);

      console.log(`文件保存成功: ${savePath}`);

      // 这里可以进一步处理：
      // - 上传到你的 S3/OSS
      // - 记录到数据库：关联 payload.metadata.userId
      // - 发送通知给用户（邮件/推送）
      // - 生成永久链接返回给前端

    } catch (err) {
      console.error('下载文件失败:', err);
    }
  }
});

app.listen(3000, () => console.log('Webhook 服务器运行在 3000 端口'));
```

#### Python/Flask 示例
```python
from flask import Flask, request
import requests
import os

app = Flask(__name__)

@app.route('/webhook/templated', methods=['POST'])
def webhook():
    payload = request.json
    print('收到事件:', payload.get('action'))

    # 快速返回 200
    if payload.get('action') == 'download' and payload.get('renderUrl'):
        url = payload['renderUrl']
        metadata = payload.get('metadata', {})

        # 异步下载（生产用 celery/threading）
        try:
            r = requests.get(url, stream=True)
            r.raise_for_status()

            file_ext = os.path.splitext(url)[1] or '.png'
            file_name = f"{payload.get('renderId', 'unknown')}{file_ext}"
            save_path = os.path.join('downloads', file_name)

            os.makedirs('downloads', exist_ok=True)
            with open(save_path, 'wb') as f:
                for chunk in r.iter_content(chunk_size=8192):
                    f.write(chunk)

            print(f'文件保存成功: {save_path}')
            # 进一步处理：上传云存储、关联用户 metadata['userId'] 等

        except Exception as e:
            print('下载失败:', e)

    return 'OK', 200

if __name__ == '__main__':
    app.run(port=3000)
```

### 注意事项
1. **链接有效期**：renderUrl 是临时的，建议**立即下载**（收到 webhook 后几分钟内）。
2. **文件格式**：根据用户选择的下载格式，URL 后缀会是 .png / .jpg / .pdf / .mp4 等。
3. **测试方法**：
   - 用 ngrok 暴露本地服务器（`ngrok http 3000`），设置到 Webhook URL。
   - 在嵌入编辑器中下载一个文件，检查服务器日志。
4. **安全**：生产环境用 HTTPS + 验证来源（检查 metadata 或 IP）。
5. **如果想提前生成文件**：不依赖用户下载，你可以用 Templated 的渲染 API（POST /v1/renders）主动生成并获取 renderUrl。

这样你就完全能拿到用户下载的实际文件了！如果你的后端是其他语言（PHP、Go、Java），或需要上传到特定云存储的代码，再告诉我具体需求。
function TemplateList() {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const API_KEY = 'YOUR_API_KEY';  // 生产环境请后端代理！
  const API_URL = 'https://api.templated.io/v1/templates?limit=50';

  useEffect(() => {
    fetch(API_URL, {
      headers: { 'Authorization': `Bearer ${API_KEY}` }
    })
      .then(res => res.json())
      .then(data => {
        setTemplates(data);  // data 是数组
        setLoading(false);
      })
      .catch(err => console.error(err));
  }, []);

  const handleSelect = (templateId) => {
    // 跳转到编辑页（可带参数）
    window.location.href = `/editor?templateId=${templateId}`;
    // 或在当前页嵌入 iframe：见下节
  };

  if (loading) return <div>加载中...</div>;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '20px' }}>
      {templates.map(tmp => (
        <div key={tmp.id} onClick={() => handleSelect(tmp.id)} style={{ cursor: 'pointer' }}>
          <img src={tmp.thumbnailUrl} alt={tmp.name} style={{ width: '100%' }} />
          <h3>{tmp.name}</h3>
          <p>{tmp.width}x{tmp.height}</p>
        </div>
      ))}
    </div>
  );
}
```

### 纯 HTML + JS 示例（无框架）
```html
<!DOCTYPE html>
<html>
<body>
  <div id="template-list"></div>

  <script>
    const API_KEY = 'YOUR_API_KEY';
    fetch('https://api.templated.io/v1/templates?limit=50', {
      headers: { 'Authorization': `Bearer ${API_KEY}` }
    })
    .then(res => res.json())
    .then(templates => {
      const container = document.getElementById('template-list');
      templates.forEach(tmp => {
        const div = document.createElement('div');
        div.innerHTML = `
          <img src="${tmp.thumbnailUrl}" width="200" />
          <h3>${tmp.name}</h3>
          <button onclick="openEditor('${tmp.id}')">编辑</button>
        `;
        container.appendChild(div);
      });
    });

    function openEditor(templateId) {
      window.location.href = `/editor.html?templateId=${templateId}`;
    }
  </script>
</body>
</html>
```

## 5. 编辑页：加载特定模板的嵌入编辑器
**核心 URL 格式**：
```
https://app.templated.io/editor/{TEMPLATE_ID}?embed={YOUR_EMBED_ID}
```

**推荐可选参数**：
- `&clone=true`：自动克隆模板（用户编辑不影响原模板，强烈推荐！）
- `&metadata=BASE64_JSON`：传递用户数据（如 userId），用于 webhook 追踪
  示例：`btoa(JSON.stringify({userId: "12345"}))`

**完整示例 URL**：
```
https://app.templated.io/editor/tpl_xxxxxxxxxxxxxxxx?embed=emb_yyyyyyyyyyyyyyyy&clone=true&metadata=eyJ1c2VySWQiOiIxMjM0NSJ9
```

**嵌入方式（推荐 embed 标签，响应式）**：
在编辑页（editor.html 或 React 组件）中：
```html
<div style="position: relative; width: 100%; height: 0; padding-bottom: 56.25%;"> <!-- 16:9 示例，可调整 -->
  <embed 
    src="https://app.templated.io/editor/tpl_xxxxxxxxxxxxxxxx?embed=xxx&clone=true"
    style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: none;"
  />
</div>
```

**动态生成（JS 示例）**：
```javascript
const urlParams = new URLSearchParams(window.location.search);
const templateId = urlParams.get('templateId');
const embedId = 'emb_yyyyyyyyyyyyyyyy';  // 你的 Embed ID
const metadata = btoa(JSON.stringify({ userId: '12345' }));  // 可选

const editorUrl = `https://app.templated.io/editor/${templateId}?embed=${embedId}&clone=true&metadata=${metadata}`;

document.getElementById('editor-container').innerHTML = `
  <embed src="${editorUrl}" style="width:100%; height:100vh; border:none;" />
`;
```

## 6. 额外建议
- **安全**：不要在前端直接暴露 API Key！建议建一个后端接口代理 `/v1/templates` 请求。
- **Webhook 集成**：如果需要接收保存/下载事件，在 Embed Setup 中设置 Webhook URL（参考之前对话）。
- **错误处理**：API 返回 401 表示 Key 无效，404 表示模板不存在。
- **测试**：先用 localhost 测试列表 → 选中 → 嵌入（确保 Embed Setup 允许开发环境）。
- **官方参考**：
  - 模板列表 API：https://templated.io/docs/templates/list
  - 嵌入编辑器：https://templated.io/docs/embed
  - 主文档：https://templated.io/docs

这个方案实现后，你的平台就能拥有完整的“模板库 + 在线编辑”功能，完全白标！如果需要特定框架（Vue/Next.js）的完整代码，或后端代理示例（Node/PHP），随时告诉我。



是的，你已经设置了 Webhook 后，当用户在嵌入编辑器中点击**下载**（或渲染输出 JPG/PNG/PDF/MP4 等）时，Templated 会实时向你的 Webhook URL 发送一个 POST 请求，里面就包含用户下载的最终文件数据（通过临时链接）。

### Webhook 下载事件的核心 Payload
当事件是 **download** 时，payload 大致是这样的（JSON 格式）：
```json
{
  "action": "download",
  "templateId": "tpl_xxxxxxxxxxxx",
  "renderId": "rnd_yyyyyyyyyyyy",               // 渲染任务 ID（可选，用于追踪）
  "renderUrl": "https://cdn.templated.io/renders/xxxxxx.png",  // **关键！这就是用户下载的文件临时链接**
  "metadata": {                                 // 你之前在 embed URL 中传递的自定义数据
    "userId": "12345",
    // ... 其他你传的字段
  }
}
```

- **`renderUrl`**：这是用户下载的**最终渲染文件**的直接 CDN 链接（临时有效，通常几小时到几天）。
- 这个链接可以直接下载文件（支持图片、PDF、视频等格式）。
- **save 事件**不会带 renderUrl（因为保存只是存模板，不生成文件）。

### 如何拿到并处理下载数据（后端代码实现）
你的服务器收到 POST 请求后，**立即从 renderUrl 下载文件**，然后保存到自己的存储（如 AWS S3、阿里云 OSS、本地磁盘），或直接转发给用户/数据库记录。

#### 推荐做法
- 快速返回 **200 OK**（别阻塞）。
- 异步下载文件（避免超时）。
- 用 metadata 关联到具体用户。

#### Python/Flask 示例
```python
from flask import Flask, request
import requests
import os

app = Flask(__name__)

@app.route('/webhook/templated', methods=['POST'])
def webhook():
    payload = request.json
    print('收到事件:', payload.get('action'))

    # 快速返回 200
    if payload.get('action') == 'download' and payload.get('renderUrl'):
        url = payload['renderUrl']
        metadata = payload.get('metadata', {})

        # 异步下载（生产用 celery/threading）
        try:
            r = requests.get(url, stream=True)
            r.raise_for_status()

            file_ext = os.path.splitext(url)[1] or '.png'
            file_name = f"{payload.get('renderId', 'unknown')}{file_ext}"
            save_path = os.path.join('downloads', file_name)

            os.makedirs('downloads', exist_ok=True)
            with open(save_path, 'wb') as f:
                for chunk in r.iter_content(chunk_size=8192):
                    f.write(chunk)

            print(f'文件保存成功: {save_path}')
            # 进一步处理：上传云存储、关联用户 metadata['userId'] 等

        except Exception as e:
            print('下载失败:', e)

    return 'OK', 200

if __name__ == '__main__':
    app.run(port=3000)
```

### 注意事项
1. **链接有效期**：renderUrl 是临时的，建议**立即下载**（收到 webhook 后几分钟内）。
2. **文件格式**：根据用户选择的下载格式，URL 后缀会是 .png / .jpg / .pdf / .mp4 等。
3. **测试方法**：
   - 用 ngrok 暴露本地服务器（`ngrok http 3000`），设置到 Webhook URL。
   - 在嵌入编辑器中下载一个文件，检查服务器日志。
4. **安全**：生产环境用 HTTPS + 验证来源（检查 metadata 或 IP）。
5. **如果想提前生成文件**：不依赖用户下载，你可以用 Templated 的渲染 API（POST /v1/renders）主动生成并获取 renderUrl。

这样你就完全能拿到用户下载的实际文件了！如果你的后端是其他语言（PHP、Go、Java），或需要上传到特定云存储的代码，再告诉我具体需求。