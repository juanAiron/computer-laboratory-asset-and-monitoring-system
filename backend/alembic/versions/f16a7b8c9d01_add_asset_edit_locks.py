"""add asset edit locks

Revision ID: f16a7b8c9d01
Revises: fe5f6a7b8c90
"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f16a7b8c9d01"
down_revision: str | None = "fe5f6a7b8c90"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "asset_edit_locks",
        sa.Column("asset_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("token", sa.String(length=64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["asset_id"], ["assets.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("asset_id"),
        sa.UniqueConstraint("token"),
    )
    op.create_index(
        op.f("ix_asset_edit_locks_expires_at"),
        "asset_edit_locks",
        ["expires_at"],
        unique=False,
    )
    op.create_index(
        op.f("ix_asset_edit_locks_user_id"),
        "asset_edit_locks",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_asset_edit_locks_user_id"), table_name="asset_edit_locks")
    op.drop_index(op.f("ix_asset_edit_locks_expires_at"), table_name="asset_edit_locks")
    op.drop_table("asset_edit_locks")
