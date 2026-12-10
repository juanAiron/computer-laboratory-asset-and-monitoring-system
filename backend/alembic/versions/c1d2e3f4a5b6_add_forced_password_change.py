"""Support forced password changes after admin resets."""
import sqlalchemy as sa
from alembic import op


revision = "c1d2e3f4a5b6"
down_revision = "b0d9c8e7f6a5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "must_change_password",
            sa.Boolean(),
            server_default=sa.false(),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "must_change_password")
