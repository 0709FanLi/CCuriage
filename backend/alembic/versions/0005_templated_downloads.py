"""Add templated_downloads table.

Revision ID: 0005_templated_downloads
Revises: 0004_hotspot_snapshots
Create Date: 2026-01-29
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = '0005_templated_downloads'
down_revision = '0004_hotspot_snapshots'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'templated_downloads',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('template_id', sa.String(length=64), nullable=True),
        sa.Column('template_name', sa.String(length=255), nullable=True),
        sa.Column('thumbnail_url', sa.Text(), nullable=True),
        sa.Column('render_id', sa.String(length=64), nullable=True),
        sa.Column('render_url', sa.Text(), nullable=True),
        sa.Column('oss_object_key', sa.String(length=512), nullable=False),
        sa.Column('oss_url', sa.Text(), nullable=False),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text('CURRENT_TIMESTAMP'),
        ),
        mysql_charset='utf8mb4',
    )
    op.create_index(
        'ix_templated_downloads_user_id',
        'templated_downloads',
        ['user_id'],
        unique=False,
    )
    op.create_index(
        'ix_templated_downloads_template_id',
        'templated_downloads',
        ['template_id'],
        unique=False,
    )
    op.create_index(
        'ix_templated_downloads_render_id',
        'templated_downloads',
        ['render_id'],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index('ix_templated_downloads_render_id', table_name='templated_downloads')
    op.drop_index('ix_templated_downloads_template_id', table_name='templated_downloads')
    op.drop_index('ix_templated_downloads_user_id', table_name='templated_downloads')
    op.drop_table('templated_downloads')

