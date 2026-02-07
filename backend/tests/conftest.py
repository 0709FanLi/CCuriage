"""Pytest fixtures and path setup."""

from __future__ import annotations

import sys
from pathlib import Path


def pytest_configure() -> None:
    """Ensure `backend/src` is importable in tests."""

    repo_root = Path(__file__).resolve().parents[2]
    src_path = repo_root / 'backend' / 'src'
    sys.path.insert(0, str(src_path))

