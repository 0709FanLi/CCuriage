"""Add audit fields to video_ai_cache.

Revision ID: 0008_video_ai_cache_audit_fields
Revises: 0007_video_ai_cache
Create Date: 2026-02-04 12:00:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "0008_video_ai_cache_audit_fields"
down_revision = "0007_video_ai_cache"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "video_ai_cache",
        sa.Column("audit_task_id", sa.String(length=128), nullable=True),
    )
    op.add_column(
        "video_ai_cache",
        sa.Column("audit_status_json", sa.Text(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("video_ai_cache", "audit_status_json")
    op.drop_column("video_ai_cache", "audit_task_id")

