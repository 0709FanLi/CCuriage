from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0013_topic_user_id"
down_revision = "0012_video_draft_key"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("topics", sa.Column("user_id", sa.Integer(), nullable=True))
    op.create_index("ix_topics_user_id", "topics", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_topics_user_id", table_name="topics")
    op.drop_column("topics", "user_id")
