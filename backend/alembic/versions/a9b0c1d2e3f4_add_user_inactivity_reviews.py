"""Track user login inactivity and administrator reviews."""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = "a9b0c1d2e3f4"
down_revision: str | Sequence[str] | None = ("fe5f6a7b8c90", "c8d9e0f12345")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column(
            "is_archived",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.execute("UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE last_login_at IS NULL")
    op.create_index("ix_users_last_login_at", "users", ["last_login_at"])
    op.create_table(
        "user_inactivity_reviews",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("inactive_since", sa.DateTime(timezone=True), nullable=False),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("detected_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("account_name_snapshot", sa.String(length=150), nullable=False),
        sa.Column("account_email_snapshot", sa.String(length=255), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("decision", sa.String(length=30), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewed_by_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(["reviewed_by_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", "inactive_since", name="uq_user_inactivity_cycle"),
    )
    op.create_index(
        "ix_user_inactivity_reviews_user_id",
        "user_inactivity_reviews",
        ["user_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_user_inactivity_reviews_user_id", table_name="user_inactivity_reviews")
    op.drop_table("user_inactivity_reviews")
    op.drop_index("ix_users_last_login_at", table_name="users")
    op.drop_column("users", "is_archived")
    op.drop_column("users", "last_login_at")
