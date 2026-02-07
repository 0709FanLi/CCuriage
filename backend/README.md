# Backend（FastAPI + MySQL）

本目录是后端服务骨架，采用企业级分层结构（API / Services / DB / Core / Config）。

## 本地启动（Docker）

在仓库根目录运行：

```bash
docker compose up --build
```

## 一键迁移（创建/更新表结构）

先启动服务后执行：

```bash
./backend/scripts/migrate.sh
```

默认会启动：
- MySQL：`localhost:3306`
- Backend：`http://localhost:8000`

