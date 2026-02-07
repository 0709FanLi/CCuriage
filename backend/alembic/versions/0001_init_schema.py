"""Init schema (users, business).

Revision ID: 0001_init_schema
Revises: 
Create Date: 2026-01-27
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = '0001_init_schema'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'users',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('email', sa.String(length=255), nullable=False),
        sa.Column('password_hash', sa.String(length=255), nullable=False),
        sa.Column('is_admin', sa.Boolean(), nullable=False, server_default=sa.text('0')),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text('CURRENT_TIMESTAMP'),
        ),
        sa.UniqueConstraint('email', name='uq_users_email'),
        mysql_charset='utf8mb4',
    )
    op.create_index('ix_users_email', 'users', ['email'], unique=False)

    op.create_table(
        'business',
        sa.Column('id', sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text('CURRENT_TIMESTAMP'),
        ),
        mysql_charset='utf8mb4',
    )
    op.create_index('ix_business_title', 'business', ['title'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_business_title', table_name='business')
    op.drop_table('business')

    op.drop_index('ix_users_email', table_name='users')
    op.drop_table('users')

