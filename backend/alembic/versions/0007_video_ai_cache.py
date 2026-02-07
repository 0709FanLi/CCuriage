"""Add video AI cache table.

Revision ID: 0007_video_ai_cache
Revises: 0006_video_downloads
Create Date: 2026-02-03 16:10:00
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = "0007_video_ai_cache"
down_revision = "0006_video_downloads"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("DROP TABLE IF EXISTS video_ai_cache")
    op.create_table(
        "video_ai_cache",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("video_url", sa.String(length=512), nullable=False),
        sa.Column("analysis_json", sa.Text(), nullable=True),
        sa.Column("social_kit_json", sa.Text(), nullable=True),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
    )
    op.create_unique_constraint("uq_video_ai_cache_video_url", "video_ai_cache", ["video_url"])


def downgrade() -> None:
    op.drop_constraint("uq_video_ai_cache_video_url", "video_ai_cache", type_="unique")
    op.drop_table("video_ai_cache")
