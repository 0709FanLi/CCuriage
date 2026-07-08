"""add topic template_ref

Revision ID: 0014_topic_template_ref
Revises: 0013_topic_user_id
Create Date: 2026-04-09
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = '0014_topic_template_ref'
down_revision = '0013_topic_user_id'
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = {col['name'] for col in inspector.get_columns('topics')}
    if 'template_ref' not in columns:
        op.add_column('topics', sa.Column('template_ref', sa.Text(), nullable=True))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    columns = {col['name'] for col in inspector.get_columns('topics')}
    if 'template_ref' in columns:
        op.drop_column('topics', 'template_ref')

