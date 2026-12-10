"""Assign lab custodians to floors."""
from alembic import op
import sqlalchemy as sa


revision = "f4a5b6c7d8e9"
down_revision = "e3f4a5b6c7d8"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "floor_custodian_assignments",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("floor_number", sa.Integer(), nullable=False),
        sa.Column("custodian_id", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(
            ["custodian_id"],
            ["users.id"],
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "floor_number",
            "custodian_id",
            name="uq_floor_custodian_assignment",
        ),
    )
    op.create_index(
        "ix_floor_custodian_assignments_floor_number",
        "floor_custodian_assignments",
        ["floor_number"],
    )
    op.create_index(
        "ix_floor_custodian_assignments_custodian_id",
        "floor_custodian_assignments",
        ["custodian_id"],
    )


def downgrade() -> None:
    op.drop_index(
        "ix_floor_custodian_assignments_custodian_id",
        table_name="floor_custodian_assignments",
    )
    op.drop_index(
        "ix_floor_custodian_assignments_floor_number",
        table_name="floor_custodian_assignments",
    )
    op.drop_table("floor_custodian_assignments")
