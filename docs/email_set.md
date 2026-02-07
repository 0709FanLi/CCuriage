## 邮箱验证码注册（可复用方案）

本文档沉淀一套**“邮箱获取验证码 → 注册时校验并消费验证码”**的完整实现，包含：

- **配置项（.env）**
- **数据表（只存 hash，不存明文验证码）**
- **验证码服务（频控/过期/消费）**
- **邮件发送服务（SMTP）**
- **FastAPI 接口（发码 + 注册）**
- **调用示例（curl）**

该实现来自本项目的现网逻辑（路径/参数一致），其它项目可直接拷贝对应模块即可复用。

---

## 接口定义（对外约定）

### 1) 发送验证码

- **Method**：`POST`
- **Path**：`/api/v1/auth/email/code`
- **Body(JSON)**：
  - **email**: `string` 必填，收件人邮箱
  - **purpose**: `string` 选填，默认 `"register"`（建议用来区分注册/重置密码/绑定邮箱等场景）
- **成功响应**：`200`

```json
{ "message": "验证码已发送到邮箱" }
```

- **常见失败**：
  - **422**：参数校验失败（邮箱格式不正确等）
  - **429**：频控触发（冷却时间/每小时上限）
  - **500**：SMTP 未配置或发送失败

---

### 2) 注册（邮箱验证码模式）

- **Method**：`POST`
- **Path**：`/api/v1/auth/register`
- **Body(JSON)**（邮箱验证码模式）：
  - **email**: `string` 必填
  - **phone**: `string` 必填（当前项目要求中国大陆手机号 `^1\d{10}$`）
  - **email_code**: `string` 必填，6 位数字
  - **purpose**: `string` 选填，默认 `"register"`（需与发码时一致）
  - **password**: `string` 必填，最短 6 位
- **成功响应**：`200`

```json
{
  "message": "注册成功",
  "username": "user@example.com",
  "user_id": 123
}
```

- **常见失败**：
  - **400**：账号已存在 / 验证码错误 / 已使用 / 已过期
  - **422**：参数格式错误
  - **500**：未捕获异常

---

## 参数配置（.env / Settings）

### SMTP 配置

在 `.env` 中配置（推荐走环境变量注入）：

```bash
# SMTP（邮箱验证码）
SMTP_HOST="smtp.example.com"
SMTP_PORT="587"
SMTP_USERNAME="no-reply@example.com"
SMTP_PASSWORD="your_password"
SMTP_FROM="no-reply@example.com"

# SSL / STARTTLS 二选一常见组合：
SMTP_SSL="false"
SMTP_STARTTLS="true"
```

### OTP（验证码）策略配置

```bash
# 邮箱验证码（OTP）参数
EMAIL_OTP_EXPIRE_MINUTES="10"        # 有效期
EMAIL_OTP_COOLDOWN_SECONDS="60"      # 冷却时间：同邮箱+同用途
EMAIL_OTP_MAX_PER_HOUR="5"           # 每小时同邮箱+同用途最大发送次数
```

### SECRET_KEY（非常关键）

验证码的 `code_hash` 采用 **HMAC-SHA256**：`HMAC(SECRET_KEY, f"{email}|{purpose}|{code}")`。

- **必须配置稳定的 `SECRET_KEY`**：如果线上更换 `SECRET_KEY`，历史验证码会全部失效。
- **不要使用默认值**：默认的 `"YOUR_SECRET_KEY_HERE_PLEASE_CHANGE"` 仅用于开发占位。

```bash
SECRET_KEY="a_strong_random_secret_key"
```

### Settings 示例（Pydantic Settings）

```python
from typing import Optional

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Security
    SECRET_KEY: str

    # SMTP（邮箱验证码）
    SMTP_HOST: Optional[str] = None
    SMTP_PORT: int = 587
    SMTP_USERNAME: Optional[str] = None
    SMTP_PASSWORD: Optional[str] = None
    SMTP_FROM: Optional[str] = None
    SMTP_SSL: bool = False
    SMTP_STARTTLS: bool = True

    # 邮箱验证码（OTP）参数
    EMAIL_OTP_EXPIRE_MINUTES: int = 10
    EMAIL_OTP_COOLDOWN_SECONDS: int = 60
    EMAIL_OTP_MAX_PER_HOUR: int = 5

    class Config:
        env_file = '.env'
        case_sensitive = True


settings = Settings()
```

---

## 依赖（requirements）

SMTP 异步发送依赖 `aiosmtplib`：

```txt
aiosmtplib
```

（若你们项目有统一的依赖锁定方式，请按你们规范写入。）

---

## 数据表设计（只存 hash，不存明文）

### SQLAlchemy Model

```python
from sqlalchemy import Column, DateTime, Integer, String, func
from your_project.models.database import Base


class EmailVerificationCode(Base):
    """邮箱验证码表（只存 hash，不存明文）。"""

    __tablename__ = 'email_verification_codes'

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, index=True, nullable=False)
    purpose = Column(String, index=True, nullable=False, default='register')
    code_hash = Column(String, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used_at = Column(DateTime, nullable=True)
    send_ip = Column(String, nullable=True)
    created_at = Column(DateTime, default=func.now(), nullable=False)
```

### 迁移/建表说明

- **必须创建 `email_verification_codes` 表**，否则发码/校验都会失败。
- 使用 Alembic 的项目：建议写标准 migration；不使用 Alembic：至少保证启动前执行建表逻辑。

---

## 邮件发送服务（SMTP）

职责：**只负责发送邮件**；验证码生成、频控、存储由更上层 OTP 服务负责。

```python
from __future__ import annotations

import logging
from email.message import EmailMessage
from typing import Optional

from your_project.config.settings import settings

logger = logging.getLogger(__name__)


class EmailServiceError(Exception):
    """邮件发送异常。"""


class EmailService:
    """基于 SMTP 的邮件发送服务。"""

    def __init__(
        self,
        *,
        host: Optional[str] = None,
        port: Optional[int] = None,
        username: Optional[str] = None,
        password: Optional[str] = None,
        from_addr: Optional[str] = None,
        starttls: Optional[bool] = None,
    ) -> None:
        self._host = host or settings.SMTP_HOST
        self._port = port or settings.SMTP_PORT
        self._username = username or settings.SMTP_USERNAME
        self._password = password or settings.SMTP_PASSWORD
        self._from_addr = from_addr or settings.SMTP_FROM or self._username
        self._ssl = settings.SMTP_SSL
        self._starttls = settings.SMTP_STARTTLS if starttls is None else starttls

    def _validate(self) -> None:
        if not self._host:
            raise EmailServiceError('SMTP_HOST 未配置')
        if not self._port:
            raise EmailServiceError('SMTP_PORT 未配置')
        if not self._username:
            raise EmailServiceError('SMTP_USERNAME 未配置')
        if not self._password:
            raise EmailServiceError('SMTP_PASSWORD 未配置')
        if not self._from_addr:
            raise EmailServiceError('SMTP_FROM 未配置')

    async def send_text_email(
        self,
        *,
        to_addr: str,
        subject: str,
        body_text: str,
    ) -> None:
        """发送纯文本邮件。"""
        self._validate()

        try:
            import aiosmtplib
        except Exception as exc:  # pragma: no cover
            raise EmailServiceError('缺少依赖 aiosmtplib，请先安装') from exc

        message = EmailMessage()
        message['From'] = self._from_addr
        message['To'] = to_addr
        message['Subject'] = subject
        message.set_content(body_text)

        logger.info('SMTP sending email to=%s subject=%s', to_addr, subject)

        try:
            await aiosmtplib.send(
                message,
                hostname=self._host,
                port=self._port,
                username=self._username,
                password=self._password,
                use_tls=self._ssl,
                start_tls=(self._starttls if not self._ssl else False),
                timeout=20,
            )
        except Exception as exc:
            logger.exception('SMTP send failed to=%s', to_addr)
            raise EmailServiceError('邮件发送失败') from exc


email_service = EmailService()
```

---

## 邮箱验证码（OTP）服务（生成/频控/校验/消费）

安全要点：

- **明文验证码只用于发邮件，不落库**
- 落库字段是 `code_hash`（HMAC-SHA256）
- 校验成功后标记 `used_at`，防止重放

```python
from __future__ import annotations

import hmac
import logging
import secrets
from datetime import datetime, timedelta
from hashlib import sha256
from typing import Optional

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from your_project.config.settings import settings
from your_project.models.tables import EmailVerificationCode

logger = logging.getLogger(__name__)


class EmailOtpError(Exception):
    """邮箱验证码服务异常。"""


def _hash_code(*, email: str, purpose: str, code: str) -> str:
    """对验证码做 HMAC-SHA256 hash（避免明文入库）。"""
    key = (settings.SECRET_KEY or '').encode('utf-8')
    msg = f'{email}|{purpose}|{code}'.encode('utf-8')
    return hmac.new(key, msg=msg, digestmod=sha256).hexdigest()


class EmailOtpService:
    """邮箱验证码服务。"""

    async def create_and_store_code(
        self,
        *,
        db: AsyncSession,
        email: str,
        purpose: str,
        send_ip: Optional[str],
    ) -> str:
        """生成并入库验证码（返回明文用于发送邮件）。"""
        now = datetime.utcnow()

        cooldown_seconds = int(settings.EMAIL_OTP_COOLDOWN_SECONDS)
        max_per_hour = int(settings.EMAIL_OTP_MAX_PER_HOUR)
        expire_minutes = int(settings.EMAIL_OTP_EXPIRE_MINUTES)

        # 1) 冷却：同邮箱+用途，N 秒内不允许重复发送
        cooldown_since = now - timedelta(seconds=cooldown_seconds)
        recent_stmt = (
            select(EmailVerificationCode)
            .where(EmailVerificationCode.email == email)
            .where(EmailVerificationCode.purpose == purpose)
            .where(EmailVerificationCode.created_at >= cooldown_since)
            .order_by(desc(EmailVerificationCode.created_at))
            .limit(1)
        )
        recent = (await db.execute(recent_stmt)).scalar_one_or_none()
        if recent:
            raise EmailOtpError(f'发送过于频繁，请 {cooldown_seconds}s 后再试')

        # 2) 每小时上限
        hour_since = now - timedelta(hours=1)
        count_stmt = (
            select(func.count())
            .select_from(EmailVerificationCode)
            .where(EmailVerificationCode.email == email)
            .where(EmailVerificationCode.purpose == purpose)
            .where(EmailVerificationCode.created_at >= hour_since)
        )
        count = int((await db.execute(count_stmt)).scalar() or 0)
        if count >= max_per_hour:
            raise EmailOtpError('发送次数过多，请稍后再试')

        # 3) 生成 6 位验证码
        code = str(secrets.randbelow(1_000_000)).zfill(6)
        code_hash = _hash_code(email=email, purpose=purpose, code=code)
        expires_at = now + timedelta(minutes=expire_minutes)

        record = EmailVerificationCode(
            email=email,
            purpose=purpose,
            code_hash=code_hash,
            expires_at=expires_at,
            used_at=None,
            send_ip=send_ip,
        )
        db.add(record)
        await db.commit()
        await db.refresh(record)

        logger.info(
            'Email OTP created email=%s purpose=%s id=%s expires_at=%s',
            email,
            purpose,
            record.id,
            record.expires_at,
        )
        return code

    async def verify_and_consume(
        self,
        *,
        db: AsyncSession,
        email: str,
        purpose: str,
        code: str,
    ) -> None:
        """校验验证码并标记 used_at。"""
        now = datetime.utcnow()
        code_hash = _hash_code(email=email, purpose=purpose, code=code)

        stmt = (
            select(EmailVerificationCode)
            .where(EmailVerificationCode.email == email)
            .where(EmailVerificationCode.purpose == purpose)
            .where(EmailVerificationCode.code_hash == code_hash)
            .order_by(desc(EmailVerificationCode.created_at))
            .limit(1)
        )
        record = (await db.execute(stmt)).scalar_one_or_none()
        if not record:
            raise EmailOtpError('验证码错误')
        if record.used_at is not None:
            raise EmailOtpError('验证码已使用')
        if record.expires_at < now:
            raise EmailOtpError('验证码已过期')

        record.used_at = now
        db.add(record)
        await db.commit()


email_otp_service = EmailOtpService()
```

---

## FastAPI Router（发码 + 注册）

### 请求/响应模型 + 发码接口

```python
import logging
import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, field_validator
from sqlalchemy.ext.asyncio import AsyncSession

from your_project.models.database import get_db
from your_project.services.email_otp_service import EmailOtpError, email_otp_service
from your_project.services.email_service import EmailServiceError, email_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix='/auth', tags=['auth'])


class EmailCodeRequest(BaseModel):
    """发送邮箱验证码请求。"""

    email: str
    purpose: str = 'register'

    @field_validator('email')
    @classmethod
    def validate_email(cls, v: str) -> str:
        if not re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]+$', v):
            raise ValueError('邮箱格式不正确')
        return v


class EmailCodeResponse(BaseModel):
    """发送邮箱验证码响应。"""

    message: str


@router.post('/email/code', response_model=EmailCodeResponse)
async def send_email_code(
    request: EmailCodeRequest,
    http_request: Request,
    db: AsyncSession = Depends(get_db),
) -> EmailCodeResponse:
    """发送邮箱验证码（用于注册）。"""
    send_ip = None
    try:
        send_ip = http_request.client.host if http_request.client else None
    except Exception:
        send_ip = None

    try:
        code = await email_otp_service.create_and_store_code(
            db=db,
            email=request.email,
            purpose=request.purpose,
            send_ip=send_ip,
        )
        await email_service.send_text_email(
            to_addr=request.email,
            subject='邮箱验证码',
            body_text=(
                '您的验证码为：'
                f'{code}\n\n'
                '验证码仅用于身份验证，请勿泄露给他人。'
            ),
        )
    except EmailOtpError as exc:
        raise HTTPException(status_code=429, detail=str(exc))
    except EmailServiceError as exc:
        raise HTTPException(status_code=500, detail=str(exc))

    return EmailCodeResponse(message='验证码已发送到邮箱')
```

### 注册接口（邮箱验证码模式）

> 注意：这里仅展示“邮箱验证码注册模式”的关键逻辑；你们项目如果还有 legacy 用户名注册等模式，可自行扩展。

```python
import re
from typing import Optional

from fastapi import Depends, HTTPException, status
from pydantic import BaseModel, field_validator, model_validator
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from your_project.models.database import get_db
from your_project.models.tables import User
from your_project.services.email_otp_service import EmailOtpError, email_otp_service
from your_project.utils.security import get_password_hash


class RegisterRequest(BaseModel):
    """邮箱验证码注册请求。"""

    email: Optional[str] = None
    phone: Optional[str] = None
    email_code: Optional[str] = None
    purpose: str = 'register'
    password: str

    @field_validator('email')
    @classmethod
    def validate_email(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        if not re.match(r'^[^@\s]+@[^@\s]+\.[^@\s]+$', v):
            raise ValueError('邮箱格式不正确')
        return v

    @field_validator('phone')
    @classmethod
    def validate_phone(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        if not re.match(r'^1\d{10}$', v):
            raise ValueError('手机号格式不正确')
        return v

    @field_validator('email_code')
    @classmethod
    def validate_email_code(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        if not re.match(r'^\d{6}$', v):
            raise ValueError('验证码格式不正确')
        return v

    @field_validator('password')
    @classmethod
    def validate_password(cls, v: str) -> str:
        if len(v) < 6:
            raise ValueError('密码长度至少 6 位')
        return v

    @model_validator(mode='after')
    def validate_mode(self) -> 'RegisterRequest':
        if self.email and self.phone and self.email_code:
            return self
        raise ValueError('注册参数不完整：请填写 email+phone+email_code')


class RegisterResponse(BaseModel):
    message: str
    username: str
    user_id: int


@router.post('/register', response_model=RegisterResponse)
async def register(
    request: RegisterRequest,
    db: AsyncSession = Depends(get_db),
) -> RegisterResponse:
    assert request.email is not None
    assert request.phone is not None
    assert request.email_code is not None

    # 1) 检查 email / phone 是否已存在
    username_for_user = request.email
    stmt = select(User).where(
        or_(
            User.username == username_for_user,
            User.email == request.email,
            User.phone == request.phone,
        )
    )
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail='账号已存在',
        )

    # 2) 校验并消费验证码（建议放在“账号已存在”校验之后，避免失败仍消耗验证码）
    try:
        await email_otp_service.verify_and_consume(
            db=db,
            email=request.email,
            purpose=request.purpose,
            code=request.email_code,
        )
    except EmailOtpError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        )

    # 3) 创建用户
    hashed_password = get_password_hash(request.password)
    new_user = User(
        username=username_for_user,
        email=request.email,
        phone=request.phone,
        hashed_password=hashed_password,
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)
    return RegisterResponse(message='注册成功', username=new_user.username, user_id=new_user.id)
```

---

## 调用示例（curl）

### 1) 发码

```bash
curl -X POST "http://localhost:8010/api/v1/auth/email/code" \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","purpose":"register"}'
```

### 2) 注册

```bash
curl -X POST "http://localhost:8010/api/v1/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email":"user@example.com",
    "phone":"13800138000",
    "email_code":"123456",
    "purpose":"register",
    "password":"your_password"
  }'
```

---

## 常见坑 / 排查

- **SMTP 配置不全**：会返回 500，通常是 `SMTP_HOST/USERNAME/PASSWORD/FROM` 缺失。
- **SECRET_KEY 变更**：会导致“验证码错误”（因为 hash 不一致）。
- **频控触发**：冷却时间内重复发码会返回 429；每小时超限也会返回 429。
- **时间与时区**：OTP 逻辑用 `datetime.utcnow()`，只用于过期判断；DB 的时间字段建议统一用 UTC 存储。

