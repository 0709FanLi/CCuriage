"""Custom exceptions for domain and infrastructure errors."""

from __future__ import annotations


class AppError(Exception):
    """Base application error."""


class AuthenticationError(AppError):
    """Raised when authentication fails."""


class AuthorizationError(AppError):
    """Raised when authorization fails."""


class NotFoundError(AppError):
    """Raised when a requested resource is not found."""


class ValidationError(AppError):
    """Raised when business validation fails."""


class ServiceUnavailableError(AppError):
    """Raised when a dependent service is unavailable."""


class UpstreamTimeoutError(AppError):
    """Raised when an upstream service request times out."""

