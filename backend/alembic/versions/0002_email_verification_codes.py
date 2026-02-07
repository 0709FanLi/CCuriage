"""Add email_verification_codes table.

Revision ID: 0002_email_verification_codes
Revises: 0001_init_schema
Create Date: 2026-01-28
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = '0002_email_verification_codes'
down_revision = '0001_init_schema'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'email_verification_codes',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('email', sa.String(length=255), nullable=False),
        sa.Column('purpose', sa.String(length=32), nullable=False, server_default='register'),
        sa.Column('code_hash', sa.String(length=64), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('send_ip', sa.String(length=64), nullable=True),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text('CURRENT_TIMESTAMP'),
        ),
        mysql_charset='utf8mb4',
    )
    op.create_index(
        'ix_email_verification_codes_email',
        'email_verification_codes',
        ['email'],
        unique=False,
    )
    op.create_index(
        'ix_email_verification_codes_purpose',
        'email_verification_codes',
        ['purpose'],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index('ix_email_verification_codes_purpose', table_name='email_verification_codes')
    op.drop_index('ix_email_verification_codes_email', table_name='email_verification_codes')
    op.drop_table('email_verification_codes')

