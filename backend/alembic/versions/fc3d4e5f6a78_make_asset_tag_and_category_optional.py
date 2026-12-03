"""Allow hardware inventory items without a tag or category."""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "fc3d4e5f6a78"
down_revision: str | None = "fb2c3d4e5f67"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("assets") as batch_op:
        batch_op.alter_column(
            "asset_tag",
            existing_type=sa.String(length=60),
            nullable=True,
        )
        batch_op.alter_column(
            "category_id",
            existing_type=sa.Integer(),
            nullable=True,
        )


def downgrade() -> None:
    with op.batch_alter_table("assets") as batch_op:
        batch_op.alter_column(
            "category_id",
            existing_type=sa.Integer(),
            nullable=False,
        )
        batch_op.alter_column(
            "asset_tag",
            existing_type=sa.String(length=60),
            nullable=False,
        )
