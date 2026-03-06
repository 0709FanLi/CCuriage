"""Application settings loaded from environment variables.

This module centralizes configuration and ensures secrets are never hard-coded.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings.

    Environment variables should be prefixed with `APP_`.
    """

    model_config = SettingsConfigDict(
        env_prefix='APP_',
        case_sensitive=False,
        extra='ignore',
        # Support local development by loading .env automatically.
        # - When running from repo root: ".env"
        # - When running from "backend/": "../.env"
        env_file=('.env', '../.env'),
        env_file_encoding='utf-8',
    )

    app_name: str = Field(default='CCuriage Backend')
    app_version: str = Field(default='0.1.0')
    env: Literal['development', 'production', 'test'] = Field(
        default='development'
    )

    log_level: str = Field(default='INFO')
    allowed_origins: str = Field(default='http://localhost:3005')

    # Runtime database DSN (async)
    # Example: mysql+aiomysql://user:pass@db:3306/content_creation?charset=utf8mb4
    db_dsn: str = Field(default='')

    # Optional sync DSN for Alembic (recommended). If empty, migrations should
    # provide it explicitly (e.g. via env var) to avoid driver mismatch.
    db_dsn_sync: str = Field(default='')
    db_pool_size: int = Field(default=20, ge=1, le=200)
    db_max_overflow: int = Field(default=40, ge=0, le=400)
    db_pool_timeout_seconds: int = Field(default=30, ge=1, le=120)
    db_pool_recycle_seconds: int = Field(default=3600, ge=60, le=86400)

    jwt_secret: str = Field(default='CHANGE_ME')
    jwt_algorithm: str = Field(default='HS256')
    jwt_expires_minutes: int = Field(default=10080)

    # Email OTP / SMTP (support both APP_* and raw keys in .env)
    secret_key: str = Field(
        default='CHANGE_ME',
        validation_alias=AliasChoices('APP_SECRET_KEY', 'SECRET_KEY'),
    )

    smtp_host: str | None = Field(
        default=None,
        validation_alias=AliasChoices('APP_SMTP_HOST', 'SMTP_HOST'),
    )
    smtp_port: int = Field(
        default=587,
        validation_alias=AliasChoices('APP_SMTP_PORT', 'SMTP_PORT'),
    )
    smtp_username: str | None = Field(
        default=None,
        validation_alias=AliasChoices('APP_SMTP_USERNAME', 'SMTP_USERNAME'),
    )
    smtp_password: str | None = Field(
        default=None,
        validation_alias=AliasChoices('APP_SMTP_PASSWORD', 'SMTP_PASSWORD'),
    )
    smtp_from: str | None = Field(
        default=None,
        validation_alias=AliasChoices('APP_SMTP_FROM', 'SMTP_FROM'),
    )
    smtp_ssl: bool = Field(
        default=False,
        validation_alias=AliasChoices('APP_SMTP_SSL', 'SMTP_SSL'),
    )
    smtp_starttls: bool = Field(
        default=True,
        validation_alias=AliasChoices('APP_SMTP_STARTTLS', 'SMTP_STARTTLS'),
    )

    email_otp_expire_minutes: int = Field(
        default=10,
        validation_alias=AliasChoices('APP_EMAIL_OTP_EXPIRE_MINUTES', 'EMAIL_OTP_EXPIRE_MINUTES'),
    )
    email_otp_cooldown_seconds: int = Field(
        default=60,
        validation_alias=AliasChoices(
            'APP_EMAIL_OTP_COOLDOWN_SECONDS',
            'EMAIL_OTP_COOLDOWN_SECONDS',
        ),
    )
    email_otp_max_per_hour: int = Field(
        default=5,
        validation_alias=AliasChoices('APP_EMAIL_OTP_MAX_PER_HOUR', 'EMAIL_OTP_MAX_PER_HOUR'),
    )
    email_otp_debug_return_code: bool = Field(
        default=True,
        validation_alias=AliasChoices(
            'APP_EMAIL_OTP_DEBUG_RETURN_CODE',
            'EMAIL_OTP_DEBUG_RETURN_CODE',
        ),
    )

    llm_base_url: str = Field(default='')
    llm_api_key: str = Field(default='')
    llm_model: str = Field(default='')

    # Script generation (DeepSeek / Gemini 3 via GRSAI proxy)
    deepseek_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            'DEEP_SEEK',
            'DEEPSEEK_API_KEY',
            'deepseek_api_key',
            'APP_DEEP_SEEK',
            'APP_DEEPSEEK_API_KEY',
        ),
    )
    grsai_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            'GRSAI_KEY',
            'GEMINI_API_KEY',
            'GEMINI3_API_KEY',
            'APP_GRSAI_KEY',
            'APP_GEMINI_API_KEY',
            'APP_GEMINI3_API_KEY',
        ),
    )
    gemini_base_url: str = Field(
        default='https://grsai.dakka.com.cn',
        validation_alias=AliasChoices('GEMINI_BASE_URL', 'APP_GEMINI_BASE_URL'),
    )
    gemini_timeout_seconds: int = Field(
        default=600,
        validation_alias=AliasChoices('GEMINI_TIMEOUT', 'APP_GEMINI_TIMEOUT'),
    )

    # Templated (server-side only)
    templated_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            'TEMPLATE_API_KEY',
            'TEMPLATED_API_KEY',
            'APP_TEMPLATE_API_KEY',
            'APP_TEMPLATED_API_KEY',
        ),
    )
    templated_base_url: str = Field(
        default='https://api.templated.io',
        validation_alias=AliasChoices('TEMPLATED_BASE_URL', 'APP_TEMPLATED_BASE_URL'),
    )

    # OSS (Aliyun) - used for webhook render asset transfer
    oss_access_key_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            'OSS_ACCESS_KEY_ID',
            'ALIYUN_OSS_ACCESS_KEY_ID',
            'ALIYUN_OSS_ACCESS_KEY_ID'.lower(),
            'APP_OSS_ACCESS_KEY_ID',
        ),
    )
    oss_access_key_secret: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            'OSS_ACCESS_KEY_SECRET',
            'ALIYUN_OSS_ACCESS_KEY_SECRET',
            'APP_OSS_ACCESS_KEY_SECRET',
        ),
    )
    oss_endpoint: str = Field(
        default='https://oss-cn-shanghai.aliyuncs.com',
        validation_alias=AliasChoices(
            'OSS_ENDPOINT',
            'ALIYUN_OSS_ENDPOINT',
            'APP_OSS_ENDPOINT',
        ),
    )
    oss_bucket_name: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            'OSS_BUCKET_NAME',
            'ALIYUN_OSS_BUCKET',
            'APP_OSS_BUCKET_NAME',
        ),
    )
    oss_public_read: bool = Field(
        default=True,
        validation_alias=AliasChoices('OSS_PUBLIC_READ', 'APP_OSS_PUBLIC_READ'),
    )
    oss_url_expire_seconds: int = Field(
        default=3600,
        validation_alias=AliasChoices(
            'OSS_URL_EXPIRE_SECONDS',
            'APP_OSS_URL_EXPIRE_SECONDS',
        ),
    )

    # Medeo (server-side only)
    medeo_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices('MEDEO_API_KEY', 'APP_MEDEO_API_KEY'),
    )
    medeo_base_url: str = Field(
        default='https://api.prd.medeo.app',
        validation_alias=AliasChoices('MEDEO_BASE_URL', 'APP_MEDEO_BASE_URL'),
    )
    medeo_oss_base_url: str = Field(
        default='https://oss.prd.medeo.app',
        validation_alias=AliasChoices('MEDEO_OSS_BASE_URL', 'APP_MEDEO_OSS_BASE_URL'),
    )

    # Qwen-VL (DashScope OpenAI compatible mode) - optional
    dashscope_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            'DASHSCOPE_API_KEY',
            'APP_DASHSCOPE_API_KEY',
        ),
    )
    qwen_base_url: str = Field(
        default='https://dashscope.aliyuncs.com/compatible-mode/v1',
        validation_alias=AliasChoices('QWEN_BASE_URL', 'APP_QWEN_BASE_URL'),
    )
    qwen_vl_model: str = Field(
        default='qwen3-vl-plus-2025-12-19',
        validation_alias=AliasChoices('QWEN_VL_MODEL', 'APP_QWEN_VL_MODEL'),
    )
    qwen_vl_timeout_seconds: int = Field(
        default=180,
        validation_alias=AliasChoices(
            'QWEN_VL_TIMEOUT_SECONDS',
            'APP_QWEN_VL_TIMEOUT_SECONDS',
        ),
    )
    qwen_vl_fps: float = Field(
        default=2.0,
        validation_alias=AliasChoices('QWEN_VL_FPS', 'APP_QWEN_VL_FPS'),
    )

    # Hotspots (Coze) - optional
    coze_api_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices('COZE_API_KEY', 'APP_COZE_API_KEY'),
    )
    coze_base_url: str = Field(
        default='https://api.coze.cn',
        validation_alias=AliasChoices('COZE_BASE_URL', 'APP_COZE_BASE_URL'),
    )
    coze_workflow_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices('COZE_WORKFLOW_ID', 'COZE_AGENT_ID', 'APP_COZE_WORKFLOW_ID'),
    )
    coze_hotspot_limit: int = Field(
        default=10,
        validation_alias=AliasChoices('COZE_HOTSPOT_LIMIT', 'APP_COZE_HOTSPOT_LIMIT'),
        ge=1,
        le=50,
    )

    # Volcengine veImageX audit - optional
    volc_access_key_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices('VOLC_ACCESS_KEY_ID', 'APP_VOLC_ACCESS_KEY_ID'),
    )
    volc_secret_access_key: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            'VOLC_SECRET_ACCESS_KEY',
            'VOLC_SECRET_KEY',
            'APP_VOLC_SECRET_ACCESS_KEY',
        ),
    )
    volc_service_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices('VOLC_SERVICE_ID', 'APP_VOLC_SERVICE_ID'),
    )
    volc_check_url: str | None = Field(
        default=None,
        validation_alias=AliasChoices('VOLC_CHECK_URL', 'APP_VOLC_CHECK_URL'),
    )
    volc_callback_url: str | None = Field(
        default=None,
        validation_alias=AliasChoices('VOLC_CALLBACK_URL', 'APP_VOLC_CALLBACK_URL'),
    )
    volc_callback_prod_url: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            'VOLC_CALLBACK_PROD_URL',
            'APP_VOLC_CALLBACK_PROD_URL',
        ),
    )
    volc_sign_region: str = Field(
        default='cn-north-1',
        validation_alias=AliasChoices('VOLC_SIGN_REGION', 'APP_VOLC_SIGN_REGION'),
    )
    volc_sign_service: str = Field(
        default='imagex',
        validation_alias=AliasChoices('VOLC_SIGN_SERVICE', 'APP_VOLC_SIGN_SERVICE'),
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Get cached settings instance.

    Returns:
        Settings: Cached settings.
    """

    return Settings()

