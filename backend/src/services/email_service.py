"""SMTP email sending service."""

from __future__ import annotations

import logging
from email.message import EmailMessage

import aiosmtplib

from config.settings import get_settings

logger = logging.getLogger(__name__)


class EmailServiceError(Exception):
    """Email sending error."""


class EmailService:
    """SMTP based email service."""

    def __init__(self) -> None:
        self._settings = get_settings()

    def _validate(self) -> None:
        s = self._settings
        if not s.smtp_host:
            raise EmailServiceError('SMTP_HOST 未配置')
        if not s.smtp_port:
            raise EmailServiceError('SMTP_PORT 未配置')
        if not s.smtp_username:
            raise EmailServiceError('SMTP_USERNAME 未配置')
        if not s.smtp_password:
            raise EmailServiceError('SMTP_PASSWORD 未配置')
        if not (s.smtp_from or s.smtp_username):
            raise EmailServiceError('SMTP_FROM 未配置')

    async def send_text_email(self, *, to_addr: str, subject: str, body_text: str) -> None:
        """Send a plain text email.

        Args:
            to_addr: Recipient email.
            subject: Email subject.
            body_text: Email body text.
        """

        self._validate()
        s = self._settings

        message = EmailMessage()
        message['From'] = s.smtp_from or s.smtp_username
        message['To'] = to_addr
        message['Subject'] = subject
        message.set_content(body_text)

        logger.info('SMTP sending email to=%s subject=%s', to_addr, subject)
        try:
            await aiosmtplib.send(
                message,
                hostname=s.smtp_host,
                port=s.smtp_port,
                username=s.smtp_username,
                password=s.smtp_password,
                use_tls=s.smtp_ssl,
                start_tls=(s.smtp_starttls if not s.smtp_ssl else False),
                timeout=20,
            )
        except Exception as exc:  # pragma: no cover
            logger.exception('SMTP send failed to=%s', to_addr)
            raise EmailServiceError('邮件发送失败') from exc


email_service = EmailService()

