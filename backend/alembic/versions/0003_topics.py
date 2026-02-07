"""Add topics table.

Revision ID: 0003_topics
Revises: 0002_email_verification_codes
Create Date: 2026-01-28
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = '0003_topics'
down_revision = '0002_email_verification_codes'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'topics',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('category', sa.String(length=32), nullable=False),
        sa.Column('tags', sa.JSON(), nullable=False),
        sa.Column('is_hot', sa.Boolean(), nullable=False, server_default=sa.text('0')),
        sa.Column('is_trending', sa.Boolean(), nullable=False, server_default=sa.text('0')),
        sa.Column('source', sa.String(length=32), nullable=True),
        sa.Column('source_ref', sa.Text(), nullable=True),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text('CURRENT_TIMESTAMP'),
        ),
        mysql_charset='utf8mb4',
    )
    op.create_index('ix_topics_title', 'topics', ['title'], unique=False)
    op.create_index('ix_topics_category', 'topics', ['category'], unique=False)
    op.create_index('ix_topics_is_hot', 'topics', ['is_hot'], unique=False)
    op.create_index('ix_topics_is_trending', 'topics', ['is_trending'], unique=False)
    op.create_index('ix_topics_source', 'topics', ['source'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_topics_source', table_name='topics')
    op.drop_index('ix_topics_is_trending', table_name='topics')
    op.drop_index('ix_topics_is_hot', table_name='topics')
    op.drop_index('ix_topics_category', table_name='topics')
    op.drop_index('ix_topics_title', table_name='topics')
    op.drop_table('topics')

