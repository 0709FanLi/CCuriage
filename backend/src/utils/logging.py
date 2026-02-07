"""Logging configuration utilities."""

from __future__ import annotations

import logging
from typing import Final

DEFAULT_LOG_FORMAT: Final[str] = (
    '%(asctime)s %(levelname)s %(name)s %(message)s'
)


def configure_logging(log_level: str) -> None:
    """Configure application logging.

    Args:
        log_level: Logging level (e.g. "INFO", "DEBUG").
    """

    logging.basicConfig(level=log_level, format=DEFAULT_LOG_FORMAT)

