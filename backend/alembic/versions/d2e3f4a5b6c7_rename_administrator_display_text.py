"""Restore the primary account's Super Administrator display name."""
import sqlalchemy as sa
from alembic import op


revision = "d2e3f4a5b6c7"
down_revision = "c1d2e3f4a5b6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE users
            SET full_name = 'Super Administrator'
            WHERE role = 'SUPER_ADMIN'
              AND full_name = 'System Super Administrator'
            """
        )
    )
    op.execute(
        sa.text(
            """
            UPDATE user_inactivity_reviews
            SET account_name_snapshot = 'Super Administrator'
            WHERE account_name_snapshot = 'System Super Administrator'
            """
        )
    )
    op.execute(
        sa.text(
            """
            UPDATE audit_logs
            SET details = REPLACE(
                REPLACE(details, 'Super_Admin requested ', 'Super Administrator requested '),
                'Super_Admin cancelled a lab reservation.',
                'Super Administrator cancelled a lab reservation.'
            )
            WHERE action IN ('LAB_RESERVATION_REQUESTED', 'LAB_RESERVATION_CANCELLED')
              AND (
                  details LIKE 'Super_Admin requested %'
                  OR details = 'Super_Admin cancelled a lab reservation.'
              )
            """
        )
    )


def downgrade() -> None:
    op.execute(
        sa.text(
            """
            UPDATE users
            SET full_name = 'System Super Administrator'
            WHERE role = 'SUPER_ADMIN'
              AND full_name = 'Super Administrator'
              AND id_number = 'SUPER-001'
            """
        )
    )
    op.execute(
        sa.text(
            """
            UPDATE user_inactivity_reviews
            SET account_name_snapshot = 'System Super Administrator'
            WHERE account_name_snapshot = 'Super Administrator'
            """
        )
    )
    op.execute(
        sa.text(
            """
            UPDATE audit_logs
            SET details = REPLACE(
                REPLACE(details, 'Super Administrator requested ', 'Super_Admin requested '),
                'Super Administrator cancelled a lab reservation.',
                'Super_Admin cancelled a lab reservation.'
            )
            WHERE action IN ('LAB_RESERVATION_REQUESTED', 'LAB_RESERVATION_CANCELLED')
              AND (
                  details LIKE 'Super Administrator requested %'
                  OR details = 'Super Administrator cancelled a lab reservation.'
              )
            """
        )
    )
