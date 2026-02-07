"""Alembic environment configuration for migrations."""

from __future__ import annotations

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from config.settings import get_settings
from db.base import Base

# Import models to register them on Base.metadata
from db import models  # noqa: F401  pylint: disable=unused-import


config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _get_sync_dsn() -> str:
    settings = get_settings()
    if settings.db_dsn_sync:
        return settings.db_dsn_sync
    raise RuntimeError(
        'APP_DB_DSN_SYNC is required for Alembic migrations '
        '(e.g. mysql+pymysql://user:pass@db:3306/dbname?charset=utf8mb4)'
    )


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""

    url = _get_sync_dsn()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={'paramstyle': 'named'},
        compare_type=True,
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""

    configuration = config.get_section(config.config_ini_section, {})
    configuration['sqlalchemy.url'] = _get_sync_dsn()
    connectable = engine_from_config(
        configuration,
        prefix='sqlalchemy.',
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
        )

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()

