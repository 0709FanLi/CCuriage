from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0012_video_draft_key"
down_revision = "0011_video_drafts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("video_drafts", sa.Column("draft_key", sa.String(length=64), nullable=True))
    op.create_index("ix_video_drafts_draft_key", "video_drafts", ["draft_key"])
    op.create_unique_constraint(
        "uq_video_drafts_user_key", "video_drafts", ["user_id", "draft_key"]
    )


def downgrade() -> None:
    op.drop_constraint("uq_video_drafts_user_key", "video_drafts", type_="unique")
    op.drop_index("ix_video_drafts_draft_key", table_name="video_drafts")
    op.drop_column("video_drafts", "draft_key")
