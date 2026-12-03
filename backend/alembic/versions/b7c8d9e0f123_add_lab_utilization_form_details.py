"""Add utilization form details to lab reservations."""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "b7c8d9e0f123"
down_revision: str | None = "a1b2c3d4e5f6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "lab_reservations",
        sa.Column(
            "activity_type",
            sa.String(length=50),
            server_default="Other",
            nullable=False,
        ),
    )
    op.add_column(
        "lab_reservations",
        sa.Column(
            "department",
            sa.String(length=100),
            server_default="",
            nullable=False,
        ),
    )
    op.add_column(
        "lab_reservations",
        sa.Column(
            "endorser_name",
            sa.String(length=150),
            server_default="",
            nullable=False,
        ),
    )
    op.add_column(
        "lab_reservations",
        sa.Column(
            "equipment_brought",
            sa.Text(),
            server_default="",
            nullable=False,
        ),
    )
    op.add_column(
        "lab_reservations",
        sa.Column(
            "participants",
            sa.JSON(),
            server_default=sa.text("'[]'"),
            nullable=False,
        ),
    )
    for column in (
        "activity_type",
        "department",
        "endorser_name",
        "equipment_brought",
        "participants",
    ):
        op.alter_column("lab_reservations", column, server_default=None)


def downgrade() -> None:
    op.drop_column("lab_reservations", "participants")
    op.drop_column("lab_reservations", "equipment_brought")
    op.drop_column("lab_reservations", "endorser_name")
    op.drop_column("lab_reservations", "department")
    op.drop_column("lab_reservations", "activity_type")
