from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0011_video_drafts"
down_revision = "0010_video_download_script"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "video_drafts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), nullable=False, index=True),
        sa.Column("topic_title", sa.String(length=255), nullable=True),
        sa.Column("topic_tags_json", sa.Text(), nullable=True),
        sa.Column("template_id", sa.String(length=64), nullable=True, index=True),
        sa.Column("template_name", sa.String(length=255), nullable=True),
        sa.Column("thumbnail_url", sa.Text(), nullable=True),
        sa.Column("script", sa.Text(), nullable=True),
        sa.Column("aspect_ratio", sa.String(length=8), nullable=True),
        sa.Column("duration_seconds", sa.Integer(), nullable=True),
        sa.Column("asset_sources_json", sa.Text(), nullable=True),
        sa.Column("reference_urls_json", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_table("video_drafts")
