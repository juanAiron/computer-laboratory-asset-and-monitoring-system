"""Add motherboard and video card asset specifications."""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "fe5f6a7b8c90"
down_revision: str | None = "fd4e5f6a7b89"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("assets", sa.Column("motherboard", sa.String(length=150), nullable=True))
    op.add_column("assets", sa.Column("video_card", sa.String(length=150), nullable=True))


def downgrade() -> None:
    op.drop_column("assets", "video_card")
    op.drop_column("assets", "motherboard")
