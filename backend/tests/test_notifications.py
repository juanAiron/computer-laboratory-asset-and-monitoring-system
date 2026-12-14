from datetime import UTC, datetime

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.features.notifications import service
from app.features.notifications.models import NotificationReadState
from app.features.users.models import User, UserInactivityReview, UserRole
from app.shared.audit import AuditLog


def _database():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    return engine


def _audit(
    actor_id: int,
    action: str,
    entity_type: str,
    entity_id: int = 1,
    created_at: datetime | None = None,
):
    return AuditLog(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        details=f"{action} details",
        created_at=created_at or datetime(2026, 1, 1, tzinfo=UTC),
    )


def test_administrator_gets_categorized_activity_and_separate_inactive_count():
    engine = _database()
    with Session(engine) as db:
        admin = User(
            email="super-admin@example.test",
            full_name="Super Administrator",
            role=UserRole.SUPER_ADMIN,
        )
        administrator = User(
            email="administrator@example.test",
            full_name="Administrator",
            role=UserRole.ADMINISTRATOR,
        )
        actor = User(
            email="actor@example.test",
            full_name="Lab Custodian",
            role=UserRole.CUSTODIAN,
        )
        db.add_all([admin, administrator, actor])
        db.flush()
        db.add_all(
            NotificationReadState(
                user_id=admin.id,
                category=category,
                last_seen_audit_id=0,
            )
            for category in service.CATEGORY_LABELS
        )
        db.add_all(
            NotificationReadState(
                user_id=administrator.id,
                category=category,
                last_seen_audit_id=0,
            )
            for category in service.CATEGORY_LABELS
        )
        db.add_all(
            [
                _audit(actor.id, "ASSET_UPDATED", "asset"),
                _audit(actor.id, "BORROW_REQUEST_APPROVED", "borrow_request", 2),
                _audit(actor.id, "USER_AUTO_DEACTIVATED", "user", 3),
            ]
        )
        db.add(
            UserInactivityReview(
                user_id=actor.id,
                inactive_since=datetime(2022, 1, 1, tzinfo=UTC),
                last_login_at=datetime(2022, 1, 1, tzinfo=UTC),
                detected_at=datetime(2026, 1, 1, tzinfo=UTC),
                account_name_snapshot="Inactive",
                account_email_snapshot="inactive@example.test",
                status="pending",
            )
        )
        db.commit()

        overview = service.get_notification_overview(db, admin)
        administrator_overview = service.get_notification_overview(db, administrator)
        counts = {item["category"]: item["unread_count"] for item in overview["categories"]}

        assert overview["inactive_account_count"] == 1
        assert overview["unread_activity_count"] == 3
        assert administrator_overview["inactive_account_count"] == 1
        assert administrator_overview["unread_activity_count"] == 3
        assert counts["assets"] == 1
        assert counts["equipment"] == 1
        assert counts["accounts"] == 1
        asset_activity = service.list_activity(db, admin, "assets")
        administrator_activity = service.list_activity(db, administrator, "assets")
        assert len(asset_activity) == 1
        assert asset_activity[0]["is_read"] is False
        assert len(administrator_activity) == 1

        service.mark_activity_read(db, admin, "assets", asset_activity[0]["id"])
        refreshed = service.get_notification_overview(db, admin)
        refreshed_counts = {
            item["category"]: item["unread_count"] for item in refreshed["categories"]
        }
        assert refreshed_counts["assets"] == 0
        assert refreshed_counts["equipment"] == 1
        assert service.list_activity(db, admin, "assets")[0]["is_read"] is True
        assert service.list_activity(db, admin, "equipment")[0]["is_read"] is False

        service.mark_activity_read(db, admin, "equipment")
        final_overview = service.get_notification_overview(db, admin)
        final_counts = {
            item["category"]: item["unread_count"] for item in final_overview["categories"]
        }
        assert final_counts["equipment"] == 0
        assert final_counts["accounts"] == 1

    engine.dispose()


def test_custodian_only_receives_relevant_activity_from_other_users():
    engine = _database()
    with Session(engine) as db:
        custodian = User(
            email="custodian@example.test",
            full_name="Custodian",
            role=UserRole.CUSTODIAN,
        )
        actor = User(
            email="head@example.test",
            full_name="Department Head",
            role=UserRole.DEPT_HEAD,
        )
        db.add_all([custodian, actor])
        db.flush()
        db.add_all(
            [
                _audit(actor.id, "ASSET_UPDATED", "asset"),
                _audit(actor.id, "BORROW_REQUEST_APPROVED", "borrow_request", 2),
                _audit(actor.id, "CLASS_SCHEDULE_UPDATED", "class_schedule", 3),
                _audit(actor.id, "USER_UPDATED", "user", 4),
            ]
        )
        db.commit()

        assert len(service.list_activity(db, custodian, "assets")) == 1
        assert len(service.list_activity(db, custodian, "equipment")) == 1
        assert service.list_activity(db, custodian, "schedules") == []
        assert service.list_activity(db, custodian, "accounts") == []
        schedule_event_id = db.scalar(
            select(AuditLog.id).where(AuditLog.action == "CLASS_SCHEDULE_UPDATED")
        )
        assert not service.mark_activity_read(
            db,
            custodian,
            "schedules",
            schedule_event_id,
        )

    engine.dispose()


def test_activity_date_filters_include_start_and_end_boundaries():
    engine = _database()
    with Session(engine) as db:
        admin = User(
            email="super-admin@example.test",
            full_name="Super Administrator",
            role=UserRole.SUPER_ADMIN,
        )
        actor = User(
            email="actor@example.test",
            full_name="Lab Custodian",
            role=UserRole.CUSTODIAN,
        )
        db.add_all([admin, actor])
        db.flush()
        db.add_all(
            [
                _audit(
                    actor.id,
                    "USER_CREATED",
                    "user",
                    created_at=datetime(2026, 1, 10, 11, 59, tzinfo=UTC),
                ),
                _audit(
                    actor.id,
                    "USER_UPDATED",
                    "user",
                    created_at=datetime(2026, 1, 10, 12, 0, tzinfo=UTC),
                ),
                _audit(
                    actor.id,
                    "USER_UPDATED",
                    "user",
                    created_at=datetime(2026, 1, 10, 14, 0, tzinfo=UTC),
                ),
                _audit(
                    actor.id,
                    "USER_DELETED",
                    "user",
                    created_at=datetime(2026, 1, 10, 14, 1, tzinfo=UTC),
                ),
            ]
        )
        db.commit()

        results = service.list_activity(
            db,
            admin,
            "accounts",
            start_at=datetime(2026, 1, 10, 12, 0, tzinfo=UTC),
            end_at=datetime(2026, 1, 10, 14, 0, tzinfo=UTC),
        )

        assert [item["action"] for item in results] == ["USER_UPDATED", "USER_UPDATED"]

    engine.dispose()
