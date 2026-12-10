"""Track read activity notifications by user and category."""
import sqlalchemy as sa

from alembic import op

revision = "b0d9c8e7f6a5"
down_revision = "a9b0c1d2e3f4"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "notification_read_states",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("category", sa.String(length=32), nullable=False),
        sa.Column(
            "last_seen_audit_id",
            sa.Integer(),
            server_default="0",
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "category"),
    )
    op.execute(
        """
        INSERT INTO notification_read_states (user_id, category, last_seen_audit_id)
        SELECT users.id, categories.category,
               COALESCE((SELECT MAX(audit_logs.id) FROM audit_logs), 0)
        FROM users
        CROSS JOIN (
            SELECT 'accounts' AS category
            UNION ALL SELECT 'reservations'
            UNION ALL SELECT 'equipment'
            UNION ALL SELECT 'assets'
            UNION ALL SELECT 'schedules'
            UNION ALL SELECT 'other_activity'
        ) AS categories
        """
    )


def downgrade() -> None:
    op.drop_table("notification_read_states")
