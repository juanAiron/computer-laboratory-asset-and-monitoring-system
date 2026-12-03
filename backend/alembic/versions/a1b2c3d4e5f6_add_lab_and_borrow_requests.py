"""Add lab reservations and equipment borrow requests."""
from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "a1b2c3d4e5f6"
down_revision: str | None = "f16a7b8c9d01"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


lab_reservation_status = postgresql.ENUM(
    "PENDING",
    "APPROVED",
    "DENIED",
    "CANCELLED",
    name="labreservationstatus",
    create_type=False,
)
borrow_request_status = postgresql.ENUM(
    "PENDING",
    "APPROVED",
    "DENIED",
    "CANCELLED",
    name="borrowrequeststatus",
    create_type=False,
)


def upgrade() -> None:
    bind = op.get_bind()
    lab_reservation_status.create(bind, checkfirst=True)
    borrow_request_status.create(bind, checkfirst=True)

    op.create_table(
        "lab_reservations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("lab_room_id", sa.Integer(), nullable=False),
        sa.Column("instructor_id", sa.Integer(), nullable=False),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("course_name", sa.String(length=100), nullable=False),
        sa.Column("purpose", sa.Text(), nullable=False),
        sa.Column("attendee_count", sa.Integer(), nullable=False),
        sa.Column("status", lab_reservation_status, nullable=False),
        sa.Column("reviewed_by_id", sa.Integer(), nullable=True),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["instructor_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["lab_room_id"], ["lab_rooms.id"]),
        sa.ForeignKeyConstraint(["reviewed_by_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_lab_reservations_id", "lab_reservations", ["id"], unique=False)
    op.create_index(
        "ix_lab_reservations_lab_room_id",
        "lab_reservations",
        ["lab_room_id"],
        unique=False,
    )
    op.create_index(
        "ix_lab_reservations_instructor_id",
        "lab_reservations",
        ["instructor_id"],
        unique=False,
    )
    op.create_index(
        "ix_lab_reservations_start_at",
        "lab_reservations",
        ["start_at"],
        unique=False,
    )
    op.create_index(
        "ix_lab_reservations_status",
        "lab_reservations",
        ["status"],
        unique=False,
    )

    op.create_table(
        "borrow_requests",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("asset_id", sa.Integer(), nullable=False),
        sa.Column("requester_id", sa.Integer(), nullable=False),
        sa.Column("reservation_id", sa.Integer(), nullable=True),
        sa.Column("requested_due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reason", sa.Text(), nullable=False),
        sa.Column("status", borrow_request_status, nullable=False),
        sa.Column("reviewed_by_id", sa.Integer(), nullable=True),
        sa.Column("review_note", sa.Text(), nullable=True),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("borrow_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["asset_id"], ["assets.id"]),
        sa.ForeignKeyConstraint(["borrow_id"], ["borrows.id"]),
        sa.ForeignKeyConstraint(["requester_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["reservation_id"], ["lab_reservations.id"]),
        sa.ForeignKeyConstraint(["reviewed_by_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("borrow_id"),
    )
    op.create_index("ix_borrow_requests_id", "borrow_requests", ["id"], unique=False)
    op.create_index(
        "ix_borrow_requests_asset_id",
        "borrow_requests",
        ["asset_id"],
        unique=False,
    )
    op.create_index(
        "ix_borrow_requests_requester_id",
        "borrow_requests",
        ["requester_id"],
        unique=False,
    )
    op.create_index(
        "ix_borrow_requests_reservation_id",
        "borrow_requests",
        ["reservation_id"],
        unique=False,
    )
    op.create_index(
        "ix_borrow_requests_status",
        "borrow_requests",
        ["status"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_borrow_requests_status", table_name="borrow_requests")
    op.drop_index("ix_borrow_requests_reservation_id", table_name="borrow_requests")
    op.drop_index("ix_borrow_requests_requester_id", table_name="borrow_requests")
    op.drop_index("ix_borrow_requests_asset_id", table_name="borrow_requests")
    op.drop_index("ix_borrow_requests_id", table_name="borrow_requests")
    op.drop_table("borrow_requests")
    op.drop_index("ix_lab_reservations_status", table_name="lab_reservations")
    op.drop_index("ix_lab_reservations_start_at", table_name="lab_reservations")
    op.drop_index("ix_lab_reservations_instructor_id", table_name="lab_reservations")
    op.drop_index("ix_lab_reservations_lab_room_id", table_name="lab_reservations")
    op.drop_index("ix_lab_reservations_id", table_name="lab_reservations")
    op.drop_table("lab_reservations")
    bind = op.get_bind()
    borrow_request_status.drop(bind, checkfirst=True)
    lab_reservation_status.drop(bind, checkfirst=True)
