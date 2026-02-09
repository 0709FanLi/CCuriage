"""Auth schemas (email OTP register/login)."""

from __future__ import annotations

import re

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator

from schemas.user import UserPublic


class EmailCodeRequest(BaseModel):
    email: EmailStr
    purpose: str = Field(default='register')


class EmailCodeResponse(BaseModel):
    message: str


class RegisterRequest(BaseModel):
    email: EmailStr
    email_code: str = Field(min_length=6, max_length=6)
    purpose: str = Field(default='register')
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @field_validator('email_code')
    @classmethod
    def validate_email_code(cls, v: str) -> str:
        if not re.match(r'^\d{6}$', v):
            raise ValueError('验证码格式不正确')
        return v

    @model_validator(mode='after')
    def validate_passwords(self) -> 'RegisterRequest':
        if self.password != self.confirm_password:
            raise ValueError('两次输入的密码不一致')
        if not _is_strong_password(self.password):
            raise ValueError('密码需包含字母、数字和特殊符号')
        return self


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator('password')
    @classmethod
    def validate_password_strength(cls, v: str) -> str:
        if not _is_strong_password(v):
            raise ValueError('密码需包含字母、数字和特殊符号')
        return v


class ResetPasswordRequest(BaseModel):
    """Reset password request."""

    email: EmailStr
    email_code: str = Field(min_length=6, max_length=6)
    purpose: str = Field(default='reset_password')
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @field_validator('email_code')
    @classmethod
    def validate_email_code(cls, v: str) -> str:
        if not re.match(r'^\d{6}$', v):
            raise ValueError('验证码格式不正确')
        return v

    @model_validator(mode='after')
    def validate_passwords(self) -> 'ResetPasswordRequest':
        if self.password != self.confirm_password:
            raise ValueError('两次输入的密码不一致')
        if not _is_strong_password(self.password):
            raise ValueError('密码需包含字母、数字和特殊符号')
        return self


class PasswordResetResponse(BaseModel):
    """Password reset response."""

    message: str


def _is_strong_password(password: str) -> bool:
    has_alpha = bool(re.search(r'[A-Za-z]', password))
    has_digit = bool(re.search(r'\d', password))
    has_special = bool(re.search(r'[^A-Za-z0-9]', password))
    return has_alpha and has_digit and has_special


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = Field(default='bearer')
    user: UserPublic

