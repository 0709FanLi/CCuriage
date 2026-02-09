from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0010_video_download_script"
down_revision = "0009_user_script_prompt"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("video_downloads", sa.Column("script", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("video_downloads", "script")
