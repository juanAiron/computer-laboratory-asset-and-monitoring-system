from datetime import datetime, timedelta, timezone

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.features.users import service
from app.features.users.models import User, UserInactivityReview, UserRole
from app.shared.audit import AuditLog


def create_database():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    return engine


def test_inactivity_monitor_deactivates_only_accounts_past_four_years():
    engine = create_database()
    now = datetime(2026, 12, 10, tzinfo=timezone.utc)
    old_user = User(
        email="old@example.test",
        full_name="Old User",
        role=UserRole.STUDENT,
        last_login_at=now - timedelta(days=4 * 365 + 2),
    )
    recent_user = User(
        email="recent@example.test",
        full_name="Recent User",
        role=UserRole.STUDENT,
        last_login_at=now - timedelta(days=4 * 365 - 2),
    )

    with Session(engine) as db:
        db.add_all([old_user, recent_user])
        db.commit()
        old_id = old_user.id
        recent_id = recent_user.id

        assert service.process_inactive_accounts(db, now) == 1
        assert service.process_inactive_accounts(db, now) == 0

        db.refresh(old_user)
        db.refresh(recent_user)
        assert old_user.is_active is False
        assert old_user.token_version == 2
        assert recent_user.is_active is True
        reviews = service.list_inactivity_reviews(db)
        assert len(reviews) == 1
        assert reviews[0].user_id == old_id
        assert reviews[0].account_email_snapshot == "old@example.test"
        assert db.get(User, recent_id).is_active is True

    engine.dispose()


def test_reactivation_resets_login_clock_and_resolves_review():
    engine = create_database()
    now = datetime(2026, 12, 10, tzinfo=timezone.utc)

    with Session(engine) as db:
        admin = User(
            email="admin@example.test",
            full_name="Administrator",
            role=UserRole.SUPER_ADMIN,
        )
        inactive = User(
            email="inactive@example.test",
            full_name="Inactive User",
            role=UserRole.STUDENT,
            last_login_at=now - timedelta(days=5 * 365),
        )
        db.add_all([admin, inactive])
        db.commit()

        assert service.process_inactive_accounts(db, now) == 1
        review = db.scalar(select(UserInactivityReview))
        resolved = service.resolve_inactivity_review(db, review.id, admin, "reactivate")

        assert resolved.status == "reactivated"
        assert inactive.is_active is True
        assert inactive.deactivated_at is None
        assert inactive.last_login_at == resolved.reviewed_at
        assert inactive.token_version == 3
        assert all(
            listed_review.id != review.id
            for listed_review in service.list_inactivity_reviews(db)
        )

    engine.dispose()


def test_anonymizing_account_keeps_foreign_key_history_and_admin_snapshot():
    engine = create_database()
    now = datetime(2026, 12, 10, tzinfo=timezone.utc)

    with Session(engine) as db:
        admin = User(
            email="admin@example.test",
            full_name="Administrator",
            role=UserRole.SUPER_ADMIN,
        )
        inactive = User(
            email="inactive@example.test",
            full_name="Inactive User",
            role=UserRole.STUDENT,
            last_login_at=now - timedelta(days=5 * 365),
        )
        db.add_all([admin, inactive])
        db.flush()
        original_user_id = inactive.id
        db.add(
            AuditLog(
                actor_id=inactive.id,
                action="SAMPLE_ACTION",
                entity_type="asset",
                entity_id=42,
                details="Historical action remains.",
            )
        )
        db.commit()

        assert service.process_inactive_accounts(db, now) == 1
        review = db.scalar(select(UserInactivityReview))
        service.resolve_inactivity_review(db, review.id, admin, "anonymize")

        db.refresh(inactive)
        assert inactive.id == original_user_id
        assert inactive.is_archived is True
        assert inactive.is_active is False
        assert inactive.email == f"deleted-user-{original_user_id}@deleted.invalid"
        assert inactive.full_name == f"Deleted user #{original_user_id}"
        assert all(user.id != original_user_id for user in service.list_users(db))
        assert review.account_email_snapshot == "inactive@example.test"
        activity = service.list_inactivity_review_activity(db, review.id)
        assert any(entry.action == "SAMPLE_ACTION" for entry in activity)
        assert any(entry.actor_id == original_user_id for entry in activity)

    engine.dispose()


def test_successful_login_updates_login_timestamp():
    engine = create_database()
    old_timestamp = datetime(2020, 1, 1, tzinfo=timezone.utc)
    with Session(engine) as db:
        user = User(
            email="student@example.test",
            full_name="Student",
            role=UserRole.STUDENT,
            last_login_at=old_timestamp,
        )
        db.add(user)
        db.commit()

        service.record_successful_login(db, user)

        assert user.last_login_at.replace(tzinfo=timezone.utc) > old_timestamp

    engine.dispose()


def test_review_activity_returns_more_than_two_hundred_entries():
    engine = create_database()
    now = datetime.now(timezone.utc)

    with Session(engine) as db:
        user = User(
            email="history@example.test",
            full_name="History User",
            role=UserRole.STUDENT,
            is_active=False,
        )
        db.add(user)
        db.flush()
        review = UserInactivityReview(
            user_id=user.id,
            inactive_since=now - timedelta(days=4 * 365 + 1),
            last_login_at=now - timedelta(days=4 * 365 + 1),
            detected_at=now,
            account_name_snapshot=user.full_name,
            account_email_snapshot=user.email,
            status="pending",
        )
        db.add(review)
        db.flush()
        db.add_all(
            AuditLog(
                actor_id=user.id,
                action="SAMPLE_ACTION",
                entity_type="asset",
                entity_id=entry_id,
                details=f"Historical action {entry_id}",
            )
            for entry_id in range(205)
        )
        db.commit()

        assert len(service.list_inactivity_review_activity(db, review.id)) == 205

    engine.dispose()
