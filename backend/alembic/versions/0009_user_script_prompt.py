"""Add script_prompt to users.

Revision ID: 0009_user_script_prompt
Revises: 0008_video_ai_cache_audit_fields
Create Date: 2026-02-05 17:30:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "0009_user_script_prompt"
down_revision = "0008_video_ai_cache_audit_fields"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("script_prompt", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "script_prompt")

