"""Add hotspot_snapshots table.

Revision ID: 0004_hotspot_snapshots
Revises: 0003_topics
Create Date: 2026-01-28
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = '0004_hotspot_snapshots'
down_revision = '0003_topics'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'hotspot_snapshots',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            'fetched_at',
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text('CURRENT_TIMESTAMP'),
        ),
        sa.Column('daily_summary', sa.Text(), nullable=False),
        sa.Column('hotspots', sa.JSON(), nullable=False),
        mysql_charset='utf8mb4',
    )
    op.create_index('ix_hotspot_snapshots_fetched_at', 'hotspot_snapshots', ['fetched_at'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_hotspot_snapshots_fetched_at', table_name='hotspot_snapshots')
    op.drop_table('hotspot_snapshots')

