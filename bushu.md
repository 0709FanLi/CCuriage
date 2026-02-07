## 部署手册（本项目下线前留档，可复用到其它项目）

本文档基于本仓库的真实部署实现（`prod.sh` + `docker-compose.prod.yml` + Nginx 配置），把**从 0 到上线**的部署细节完整记录下来，方便你把“同样的部署方案”迁移到其它项目。

> 说明：
> - 本项目的生产部署采用 **Docker Compose**，端口避让：**前端 8001 / 后端 8002**（避免占用 80/8000）。
> - 前端 Nginx 在容器内代理 `/api/` 到后端容器；数据库/Redis 仅绑定到 `127.0.0.1`（不对公网暴露）。
> - 部署脚本：`deploy_prod.sh`（本地执行，上传产物并在服务器上完成更新/回滚）。

---

## 0. 安全建议：生产 MySQL 强密码与注入方式（推荐）

生产环境不要使用 `root` / `ccuriage` 这类弱默认密码。你可以通过 **`MYSQL_*` 环境变量**覆盖 `docker-compose.prod.yml` 的默认值：

- **需要配置的变量**：
  - `MYSQL_DATABASE`
  - `MYSQL_USER`
  - `MYSQL_PASSWORD`
  - `MYSQL_ROOT_PASSWORD`
- **推荐强度**：
  - 长度 **≥ 24**
  - 使用密码管理器生成随机值
  - 避免在多个环境复用同一套密码
- **注意 compose 的 `$` 转义**：
  - 若密码中包含 `$`，在 docker compose 的 `.env` 文件中需要写成 `$$`，否则会被当成变量插值，导致解析异常或取值为空。
- **影响范围**：
  - 修改 root 密码后，`deploy/backup_mysql_to_oss.sh` 与 `deploy/restore_mysql_from_oss.sh` 会使用 `MYSQL_ROOT_PASSWORD` 连接数据库（本项目已支持）。

---

## 1. 架构与端口

### 1.1 容器与端口映射（生产）

来自 `docker-compose.prod.yml`：

- **frontend**（Nginx）：
  - 容器端口 `80`
  - 宿主机端口 **`8001:80`**
  - 健康检查：`GET http://localhost/health`
- **backend**（FastAPI/Uvicorn）：
  - 容器端口 `8000`
  - 宿主机端口 **`8002:8000`**
  - 健康检查：`GET http://localhost:8000/health`
- **postgres**：
  - 宿主机 `127.0.0.1:5432:5432`（仅本机访问）
- **redis**：
  - 宿主机 `127.0.0.1:6379:6379`（仅本机访问）
- **celery-worker**：
  - 使用与 backend 相同镜像
  - command：`celery -A src.tasks.celery_app worker --loglevel=info --concurrency=15`

### 1.2 对外访问地址（默认）

部署完成后：

- **前端**：`http://<server-ip>:8001`
- **后端 API**：`http://<server-ip>:8002`
- **后端 Swagger**：`http://<server-ip>:8002/docs`

> 如果你希望走域名（如 `content.curiage.com`），可把域名解析到服务器 IP，然后在安全组放行 8001/8002，或额外用宿主机 Nginx/SLB 做 80/443 反代到 8001/8002（推荐用于正式域名+HTTPS）。

### 1.3 域名复用与 HTTPS（推荐做法）

如果你想“继续使用这个项目的域名”，一般有两种方式：

#### 方式 A：域名带端口访问（最快，但不够标准）

1) 把域名 A 记录解析到服务器公网 IP  
2) 安全组放行 `8001/tcp`、`8002/tcp`  
3) 访问：

- 前端：`http://your-domain.com:8001`
- 后端：`http://your-domain.com:8002`

缺点：

- URL 需要带端口
- HTTPS 配置相对麻烦（证书通常绑定 443）

#### 方式 B：宿主机/SLB 使用 80/443 反代（标准生产推荐）

目标：

- 用户只访问 `https://your-domain.com`
- 宿主机 Nginx（或 SLB/Ingress）把流量转发到本机的 `8001`（前端容器）
- `/api/` 的转发可以交给前端容器内的 Nginx（本项目已配置），也可以在宿主机层单独代理到 `8002`

步骤（以宿主机 Nginx + Let's Encrypt 为例）：

1) DNS：

- 域名 A 记录 → 服务器公网 IP

2) 安全组：

- 放行 `80/tcp`、`443/tcp`（给 Nginx + 证书签发）
- （可选）不再对公网开放 `8001/tcp`、`8002/tcp`，只保留给本机

3) （可选但强烈建议）把 compose 的 8001/8002 只绑定本机，避免对公网直出：

- 将 `docker-compose.prod.yml` 中端口映射改为类似：
  - 前端：`127.0.0.1:8001:80`
  - 后端：`127.0.0.1:8002:8000`

4) 宿主机安装 Nginx：

```bash
sudo apt-get update
sudo apt-get install -y nginx
```

5) 配置站点（示例：把所有流量转到前端容器 8001；前端容器再代理 `/api/`）：

新建 `/etc/nginx/sites-available/content.conf`：

```nginx
server {
  listen 80;
  server_name your-domain.com www.your-domain.com;

  client_max_body_size 100m;

  location / {
    proxy_pass http://127.0.0.1:8001;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    proxy_connect_timeout 600s;
    proxy_send_timeout 600s;
    proxy_read_timeout 600s;
  }
}
```

启用配置并重载：

```bash
sudo ln -sf /etc/nginx/sites-available/content.conf /etc/nginx/sites-enabled/content.conf
sudo nginx -t
sudo systemctl reload nginx
```

6) 配置 HTTPS（certbot）：

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.com -d www.your-domain.com
```

> 提醒：证书签发要求 80/443 可从公网访问；如果你前面把 8001/8002 改为仅本机绑定，则更符合生产安全模型。

#### 结论：是否必须用 8001 端口？

不是必须。

- **要想用户访问 `http://content.curiage.com/` 这种“不带端口”的 URL**，本质上必须让公网能访问到 **80（HTTP）**（以及可选的 443/HTTPS）。
- 本项目选择了 **容器对外暴露 8001/8002** 是为了避让端口冲突；你完全可以在新项目里：
  - 继续沿用 8001/8002（对外带端口），或
  - **用宿主机 Nginx/SLB 占用 80/443**，再把流量反代到 8001（推荐），这样用户访问域名就不需要写端口。

#### 以 `content.curiage.com` 为例（直接复用域名的最小步骤）

1) DNS：把 `content.curiage.com` 的 A 记录指向新项目服务器公网 IP  
2) 安全组：放行 `80/tcp`（若要 HTTPS 再放行 `443/tcp`）  
3) 宿主机 Nginx：

- `server_name` 写成 `content.curiage.com`
- `proxy_pass` 写成 `http://127.0.0.1:8001`（保持容器端口不变）

这样 `http://content.curiage.com/` 就会直接打开新项目页面，不需要 `:8001`。

### 1.4 完全替代旧项目（保留域名）的切换方案（建议按这个做）

你的目标是“域名必须保留、项目完全替代”。实践上建议用**反向代理入口不变**（`content.curiage.com`），把后端上游切到新项目即可。

迁移切换有两种场景：

#### 场景 1：仍在同一台服务器上替换（DNS 不动）

1) 确认当前 80 端口是谁在提供 `content.curiage.com`：

- 常见是宿主机 Nginx；也可能是云 SLB/WAF/Ingress。
- 在服务器可用命令排查（示例）：

```bash
sudo ss -lntp | grep ':80'
sudo nginx -t 2>/dev/null || true
```

2) 下线旧项目（避免端口冲突）：

- 如果旧项目就是本仓库的 compose：

```bash
cd /opt/content-creation-prod
docker-compose -f docker-compose.prod.yml down
```

3) 上线新项目（端口可复用）：

- 你可以让新项目继续占用本机 `127.0.0.1:8001`（前端入口）/`127.0.0.1:8002`（后端入口），这样宿主机反代几乎不用动；
- 或者新项目改成其它端口，再修改宿主机 Nginx 的 `proxy_pass` 指向新端口。

4) 验证：

- `curl -I http://content.curiage.com/`
- 页面打开后，确认 `/api/health` 或后端健康检查链路正常（依据新项目定义）

5) 清理旧项目资源（可选，确认稳定后再做）：

- `docker volume ls` / `docker volume rm ...`（谨慎）
- 删除旧目录 `/opt/content-creation-prod`

#### 场景 2：替换到新服务器（需要改 DNS）

1) 在新服务器先把新项目部署好（建议先用 `http://<new-ip>:port` 验证）
2) DNS 把 `content.curiage.com` 的 A 记录指向新服务器公网 IP
3) 新服务器安全组放行 `80/tcp`（可选 `443/tcp`）
4) 等待 DNS 生效后再下线旧服务器上的旧项目（降低切换风险）

> 如果你的域名入口在云 SLB：通常无需改 DNS，而是把 SLB 后端服务器组改到新服务器/新端口即可，切换更快。

---

## 2. 依赖与准备

### 2.1 本地机器（执行 `prod.sh` 的机器）

必需：

- `sshpass`
- `rsync`
- `docker-compose.prod.yml`
- `.env`（生产环境变量）
- `deploy-config`（服务器信息）

`prod.sh` 内置检查：

- `deploy-config` 必须存在（可从 `deploy-config.example` 复制）
- `.env` 必须存在
- `docker-compose.prod.yml` 必须存在

### 2.2 服务器（目标机）

脚本会自动检查并安装：

- Docker
- docker-compose

可选：

- `firewalld`（若存在且运行，会写入 8001/8002 端口规则；否则跳过）

> 仍需在云厂商 **安全组** 放行 `8001/tcp`、`8002/tcp`。

---

## 3. 配置文件清单（迁移时必看）

### 3.1 `deploy-config`（本地部署脚本使用）

模板文件：`deploy-config.example`

字段说明：

```bash
SERVER_IP="your-server-ip"
SERVER_USER="root"

# 注意：密码里包含 $ 等字符时，必须用单引号
SERVER_PASSWORD='your-server-password'

DEPLOY_PATH="/opt/content-creation-prod"
```

> 安全建议：迁移到其它项目时，尽量改用 SSH Key 登录，避免明文密码 + sshpass。

### 3.2 `.env`（生产环境变量）

脚本会把仓库根目录的 `.env` 上传到服务器 `$DEPLOY_PATH/.env` 并用于 `docker-compose.prod.yml`。

强烈建议迁移时做：

- **不要提交真实 `.env` 到 git**
- 生产 `.env` 使用运维安全渠道下发（CI/CD Secret、SOPS、Vault 等）

`docker-compose.prod.yml` 中后端与 worker 需要的关键配置类目：

- **数据库/Redis**：`POSTGRES_DB/USER/PASSWORD`、`REDIS_PASSWORD`
- **JWT**：`SECRET_KEY` 等
- **OSS**：`OSS_ACCESS_KEY_ID/OSS_ACCESS_KEY_SECRET/OSS_BUCKET_NAME/OSS_ENDPOINT`
- **LLM**：`DEEP_SEEK`、`DASHSCOPE_API_KEY`、`OPENAI_API_KEY/OPENAI_BASE_URL`、`GRSAI_KEY` 等
- **热点（Coze）**：`COZE_API_KEY/COZE_AGENT_ID/COZE_BOT_ID`
- **视频生成（火山）**：`VOLC_ACCESS_KEY_ID/VOLC_SECRET_ACCESS_KEY/HUOSHAN_API_KEY/...`

> 迁移到其它项目时：优先保留同名 env 键，避免改动大量代码。

### 3.3 Nginx 配置（容器内）

前端容器（Nginx）有两套配置：

- `content-creation-frontend/nginx.conf`：Nginx 主配置
- `content-creation-frontend/nginx-site.conf`：默认站点配置（超时 60s）
- 根目录 `nginx-custom.conf`：生产覆盖配置（超时 600s，server_name 更完整）

生产 compose 中挂载的是：

```yaml
frontend:
  volumes:
    - ./nginx-custom.conf:/etc/nginx/conf.d/default.conf:ro
```

`nginx-custom.conf` 的关键点：

- `/api/` 代理到 `http://backend:8000`
- 大文件上传：`client_max_body_size 100M`
- 长耗时接口：`proxy_read_timeout 600s`（适合生成/渲染）
- Vue history：`try_files $uri $uri/ /index.html`
- `server_name` 包含域名与 IP（迁移时请改成你的新域名/新 IP）

---

## 4. 部署流程（本项目 prod.sh 的真实步骤）

### 4.1 一次性初始化（首次部署）

1) 准备本地配置：

- `cp deploy-config.example deploy-config` 并填好服务器信息
- 准备好 `.env`（生产配置）

2) 执行部署：

```bash
./prod.sh
```

脚本做的事情（按顺序）：

- 本地检查：`sshpass`、`.env`、`docker-compose.prod.yml`
- 服务器准备：安装 Docker + docker-compose（若未安装）
- 创建部署目录：`mkdir -p $DEPLOY_PATH`
- **部署前备份数据库**：若检测到 `content-creation-postgres-prod` 容器运行，则执行 `/root/backup_db.sh`
  - 注意：这个脚本在服务器上，**不在仓库里**。迁移到其它项目时请自己实现备份脚本或改为标准 `pg_dump`。
- 上传代码：`rsync` 后端与前端（排除缓存/构建产物）
- 上传配置：`docker-compose.prod.yml`、`nginx-custom.conf`、`.env`
- 防火墙：若 `firewalld` 运行则放行 8001/8002
- 服务器构建与启动：
  - `docker-compose down`
  - `docker-compose build`（支持 `NO_CACHE=1` 禁用缓存）
  - 先启动 postgres/redis
  - **执行 alembic 迁移**：`alembic upgrade head`
  - 启动全部服务：`docker-compose up -d`
- 健康检查：
  - 前端：`curl http://localhost:8001/health`
  - 后端：`curl http://localhost:8002/health`

### 4.2 NO_CACHE 模式（谨慎）

若你需要强制重新构建（不使用缓存）：

```bash
NO_CACHE=1 ./prod.sh
```

注意：

- 服务器上 build 可能需要外网访问 apt/pip/npm，若服务器无外网会失败。
- 更推荐在可联网环境 build 镜像并推镜像仓库，服务器只 pull（迁移项目时可升级到这种方式）。

---

## 5. 数据库迁移（非常关键）

`prod.sh` 的核心经验是：

- **先起数据库/Redis → 再跑迁移 → 最后起业务容器**
- 并且脚本在迁移后做了字段校验（示例是 `projects.reference_image_urls`）

原因：

- 仅靠 ORM 的 `create_all` 只会补缺表，不会为已有表补新字段，容易导致线上 500。

迁移命令（在服务器 `$DEPLOY_PATH`）：

```bash
docker-compose -f docker-compose.prod.yml run --rm --no-deps backend bash -lc 'cd /app && alembic upgrade head'
```

---

## 6. 运维管理命令（服务器上）

SSH 登录服务器后：

```bash
cd /opt/content-creation-prod

docker-compose -f docker-compose.prod.yml ps
docker-compose -f docker-compose.prod.yml logs -f
docker-compose -f docker-compose.prod.yml restart
docker-compose -f docker-compose.prod.yml down
```

查看单个服务日志：

```bash
docker-compose -f docker-compose.prod.yml logs -f backend
docker-compose -f docker-compose.prod.yml logs -f frontend
docker-compose -f docker-compose.prod.yml logs -f celery-worker
docker-compose -f docker-compose.prod.yml logs -f postgres
docker-compose -f docker-compose.prod.yml logs -f redis
```

---

## 7. 常见问题排查（迁移时经常用到）

### 7.1 前端能打开，但接口 502/504

优先检查：

- 前端 nginx 是否正确代理到 `backend:8000`
  - 看前端容器日志：`frontend-error.log`
- 后端容器是否健康：
  - `docker-compose ps`
  - `curl http://localhost:8002/health`
- 长耗时接口超时：
  - 本项目生产用 `nginx-custom.conf` 把 `proxy_read_timeout` 拉到 600s

### 7.2 后端启动但接口 500：字段/表缺失

- 典型原因：没有执行 alembic migration
- 处理：
  - 重新执行 `alembic upgrade head`
  - 确认迁移文件确实在镜像里（脚本有做 test -f 校验）

### 7.3 服务器构建失败（npm/pip/apt 下载失败）

- 原因：服务器无外网 / DNS / 代理阻断
- 处理：
  - 不要用 `NO_CACHE=1`
  - 改为“本地/CI build → 推镜像仓库 → 服务器 pull”

### 7.4 端口不可访问

- 云安全组未放行：8001/8002
- 服务器防火墙未放行：firewalld/iptables
- 容器未启动或端口映射错误：`docker-compose ps`

---

## 8. 下线/清理（本项目下线时参考）

> 下线前强烈建议：备份数据库与关键上传文件（`uploads/`）。

### 8.1 停止服务

```bash
cd /opt/content-creation-prod
docker-compose -f docker-compose.prod.yml down
```

### 8.2 （可选）删除数据卷（不可逆）

```bash
docker-compose -f docker-compose.prod.yml down -v
```

### 8.3 清理部署目录

```bash
rm -rf /opt/content-creation-prod
```

---

## 9. 迁移到其它项目的最小改动点（Checklist）

- **端口**：是否继续用 8001/8002（避免冲突）？
- **域名**：修改 `nginx-custom.conf` 的 `server_name`
- **DEPLOY_PATH**：改成新项目目录
- **容器名**：可按需改（避免与旧项目重名）
- **.env**：替换为新项目的 API Key/OSS/DB/JWT 等配置
- **数据库迁移链**：确认新项目迁移脚本可执行（`alembic upgrade head`）

