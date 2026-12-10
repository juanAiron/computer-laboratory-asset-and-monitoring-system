from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.permissions import get_current_user
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.features.users import service
from app.features.users.models import User, UserInactivityReview, UserRole
from app.features.users.router import router as users_router
from app.shared.audit import AuditLog


def _database():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    return engine


def test_administrator_anonymizes_user_and_retains_audit_history():
    engine = _database()
    db = Session(engine)
    non_admin = User(
        email="staff@example.test",
        full_name="TRIL Coordinator",
        role=UserRole.TRIL_ADMIN,
    )
    super_admin = User(
        email="super-admin@example.test",
        full_name="Super Administrator",
        role=UserRole.SUPER_ADMIN,
    )
    administrator = User(
        email="administrator@example.test",
        full_name="Administrator",
        role=UserRole.ADMINISTRATOR,
    )
    target = User(
        id_number="1234567",
        email="user@example.test",
        full_name="User To Delete",
        role=UserRole.CUSTODIAN,
        password_hash=hash_password("ExistingPassword1!"),
        must_change_password=True,
    )
    db.add_all([non_admin, administrator, super_admin, target])
    db.flush()
    original_user_id = target.id
    old_token_version = target.token_version
    db.add(
        AuditLog(
            actor_id=target.id,
            action="ASSET_UPDATED",
            entity_type="asset",
            entity_id=42,
            details="Historical activity.",
        )
    )
    db.add(
        UserInactivityReview(
            user_id=target.id,
            inactive_since=datetime(2022, 1, 1, tzinfo=timezone.utc),
            last_login_at=datetime(2022, 1, 1, tzinfo=timezone.utc),
            detected_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
            account_name_snapshot=target.full_name,
            account_email_snapshot=target.email,
            status="pending",
        )
    )
    db.commit()
    active_user = {"user": non_admin}

    app = FastAPI()
    app.include_router(users_router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: active_user["user"]
    app.dependency_overrides[get_db] = lambda: db

    with TestClient(app) as client:
        denied = client.delete(f"/api/v1/users/{target.id}")
        active_user["user"] = administrator
        administrator_denied = client.delete(f"/api/v1/users/{target.id}")
        active_user["user"] = super_admin
        response = client.delete(f"/api/v1/users/{target.id}")

    assert denied.status_code == 403
    assert administrator_denied.status_code == 403
    assert response.status_code == 204
    retained_user = db.get(User, original_user_id)
    assert retained_user is not None
    assert retained_user.email == f"deleted-user-{original_user_id}@deleted.invalid"
    assert retained_user.full_name == f"Deleted user #{original_user_id}"
    assert retained_user.id_number is None
    assert retained_user.password_hash is None
    assert retained_user.must_change_password is False
    assert retained_user.is_active is False
    assert retained_user.is_archived is True
    assert retained_user.token_version == old_token_version + 1
    assert all(user.id != original_user_id for user in service.list_users(db))

    historical_activity = db.scalar(
        select(AuditLog).where(AuditLog.action == "ASSET_UPDATED")
    )
    assert historical_activity is not None
    assert historical_activity.actor_id == original_user_id
    deletion_audit = db.scalar(
        select(AuditLog).where(AuditLog.action == "USER_ACCOUNT_ANONYMIZED")
    )
    assert deletion_audit is not None
    review = db.scalar(select(UserInactivityReview))
    assert review.status == "anonymized"
    assert review.reviewed_by_id == super_admin.id

    db.close()
    engine.dispose()


def test_super_administrator_cannot_delete_self_or_another_super_administrator():
    engine = _database()
    with Session(engine) as db:
        actor = User(
            email="admin@example.test",
            full_name="Super Administrator",
            role=UserRole.SUPER_ADMIN,
        )
        another_admin = User(
            email="another-admin@example.test",
            full_name="Another Super Administrator",
            role=UserRole.SUPER_ADMIN,
            password_hash=hash_password("ExistingPassword1!"),
        )
        db.add_all([actor, another_admin])
        db.commit()

        for user_id in (actor.id, another_admin.id):
            try:
                service.delete_user_account(db, user_id, actor)
            except HTTPException as error:
                assert error.status_code == 409
            else:
                raise AssertionError("Administrator deletion should be rejected")

    engine.dispose()
