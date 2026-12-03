"""Add requester remarks to lab reservations."""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "c8d9e0f12345"
down_revision: str | None = "b7c8d9e0f123"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "lab_reservations",
        sa.Column("remarks", sa.Text(), server_default="", nullable=False),
    )
    op.alter_column("lab_reservations", "remarks", server_default=None)


def downgrade() -> None:
    op.drop_column("lab_reservations", "remarks")
