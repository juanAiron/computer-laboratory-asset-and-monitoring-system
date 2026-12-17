import re

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.permissions import (
    _get_current_user,
    get_current_user,
    get_current_user_for_password_change,
)
from app.core.security import create_access_token, hash_password, verify_password
from app.db.base import Base
from app.db.session import get_db
from app.features.auth.schemas import UserSummary
from app.features.users import service
from app.features.users.models import User, UserRole
from app.features.users.router import router as users_router
from app.features.users.schemas import PasswordChange
from app.shared.audit import AuditLog


def _database():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    return engine


def test_administrator_reset_generates_temporary_password_and_requires_change():
    engine = _database()
    with Session(engine) as db:
        admin = User(
            email="admin@example.test",
            full_name="Administrator",
            role=UserRole.SUPER_ADMIN,
        )
        target = User(
            email="user@example.test",
            full_name="Local User",
            role=UserRole.CUSTODIAN,
            password_hash=hash_password("OldPassword1!"),
        )
        db.add_all([admin, target])
        db.commit()
        original_token_version = target.token_version

        temporary_password = service.reset_user_password(db, target.id, admin)

        assert len(temporary_password) >= 10
        assert re.search(r"[A-Z]", temporary_password)
        assert re.search(r"[a-z]", temporary_password)
        assert re.search(r"\d", temporary_password)
        assert re.search(r"[!@#$%^&*(),.?\":{}|<>\-_=+\[\]\\\/;'`~]", temporary_password)
        assert verify_password(temporary_password, target.password_hash)
        assert target.must_change_password is True
        assert target.token_version == original_token_version + 1
        assert UserSummary.model_validate(target).must_change_password is True

        audit = db.scalar(
            select(AuditLog).where(AuditLog.action == "USER_PASSWORD_RESET_BY_ADMIN")
        )
        assert audit is not None
        assert temporary_password not in (audit.details or "")

    engine.dispose()


def test_administrator_can_set_a_local_password_for_google_only_student():
    engine = _database()
    with Session(engine) as db:
        admin = User(
            email="admin@example.test",
            full_name="Administrator",
            role=UserRole.SUPER_ADMIN,
        )
        student = User(
            email="student@slu.edu.ph",
            full_name="Google Student",
            role=UserRole.STUDENT,
            password_hash=None,
        )
        db.add_all([admin, student])
        db.commit()
        original_token_version = student.token_version

        temporary_password = service.reset_user_password(db, student.id, admin)

        assert verify_password(temporary_password, student.password_hash)
        assert student.has_local_password is True
        assert student.must_change_password is True
        assert student.token_version == original_token_version + 1

    engine.dispose()


def test_forced_password_change_blocks_regular_requests_but_allows_change_endpoint():
    engine = _database()
    with Session(engine) as db:
        user = User(
            email="user@example.test",
            full_name="Local User",
            role=UserRole.STUDENT,
            password_hash=hash_password("Temporary1!"),
            must_change_password=True,
        )
        db.add(user)
        db.commit()
        token = create_access_token(user.id, user.role.value, user.token_version)
        credentials = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)

        with pytest.raises(HTTPException) as error:
            _get_current_user(credentials, db)
        assert error.value.status_code == 403
        assert get_current_user_for_password_change(credentials, db) == user

    engine.dispose()


def test_changing_temporary_password_clears_forced_change_flag():
    engine = _database()
    with Session(engine) as db:
        user = User(
            email="user@example.test",
            full_name="Local User",
            role=UserRole.STUDENT,
            password_hash=hash_password("Temporary1!"),
            must_change_password=True,
        )
        db.add(user)
        db.commit()
        old_token_version = user.token_version

        updated_user = service.change_password(
            db,
            user,
            PasswordChange(
                current_password="Temporary1!",
                new_password="NewPassword2",
                confirm_password="NewPassword2",
            ),
        )

        assert updated_user.must_change_password is False
        assert updated_user.token_version == old_token_version + 1
        assert verify_password("NewPassword2", updated_user.password_hash)

    engine.dispose()


def test_reset_endpoint_rejects_non_administrator():
    engine = _database()
    db = Session(engine)
    non_admin = User(
        email="staff@example.test",
        full_name="TRIL Coordinator",
        role=UserRole.TRIL_ADMIN,
    )
    super_admin = User(
        email="admin@example.test",
        full_name="Administrator",
        role=UserRole.SUPER_ADMIN,
    )
    target = User(
        email="user@example.test",
        full_name="Local User",
        role=UserRole.CUSTODIAN,
        password_hash=hash_password("OldPassword1!"),
    )
    db.add_all([non_admin, super_admin, target])
    db.commit()
    active_user = {"user": non_admin}

    app = FastAPI()
    app.include_router(users_router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: active_user["user"]
    app.dependency_overrides[get_db] = lambda: db

    with TestClient(app) as client:
        denied = client.post(f"/api/v1/users/{target.id}/reset-password")
        active_user["user"] = super_admin
        listed_users = client.get("/api/v1/users")
        reset = client.post(f"/api/v1/users/{target.id}/reset-password")

    assert denied.status_code == 403
    assert listed_users.status_code == 200
    target_data = next(item for item in listed_users.json() if item["id"] == target.id)
    assert target_data["has_local_password"] is True
    assert "last_login_at" in target_data
    assert "password_hash" not in target_data
    assert reset.status_code == 200
    temporary_password = reset.json()["temporary_password"]
    assert verify_password(temporary_password, target.password_hash)
    assert target.must_change_password is True

    db.close()
    engine.dispose()


def test_department_head_cannot_create_users():
    engine = _database()
    db = Session(engine)
    department_head = User(
        email="dept.head@example.test",
        full_name="Department Head",
        role=UserRole.DEPT_HEAD,
    )
    db.add(department_head)
    db.commit()

    app = FastAPI()
    app.include_router(users_router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: department_head
    app.dependency_overrides[get_db] = lambda: db

    with TestClient(app) as client:
        response = client.post(
            "/api/v1/users",
            json={
                "email": "new.student@slu.edu.ph",
                "full_name": "New Student",
                "role": "student",
                "course_year": "BSIT 2",
            },
        )

    assert response.status_code == 403
    db.close()
    engine.dispose()


def test_administrator_can_use_admin_endpoints_but_cannot_change_user_roles():
    engine = _database()
    db = Session(engine)
    administrator = User(
        email="administrator@example.test",
        full_name="Administrator",
        role=UserRole.ADMINISTRATOR,
    )
    target = User(
        email="user@example.test",
        full_name="Local User",
        role=UserRole.CUSTODIAN,
        password_hash=hash_password("OldPassword1!"),
    )
    db.add_all([administrator, target])
    db.commit()
    active_user = {"user": administrator}

    app = FastAPI()
    app.include_router(users_router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: active_user["user"]
    app.dependency_overrides[get_db] = lambda: db

    with TestClient(app) as client:
        reset = client.post(f"/api/v1/users/{target.id}/reset-password")
        role_change = client.patch(
            f"/api/v1/users/{target.id}",
            json={"role": "student"},
        )
        status_change = client.patch(
            f"/api/v1/users/{target.id}",
            json={"is_active": False},
        )

    assert reset.status_code == 200
    assert role_change.status_code == 403
    assert target.role == UserRole.CUSTODIAN
    assert status_change.status_code == 200
    assert target.is_active is False

    db.close()
    engine.dispose()


def test_super_administrator_can_assign_administrator_role():
    engine = _database()
    db = Session(engine)
    super_administrator = User(
        email="super-admin@example.test",
        full_name="Super Administrator",
        role=UserRole.SUPER_ADMIN,
    )
    target = User(
        email="user@example.test",
        full_name="Local User",
        role=UserRole.CUSTODIAN,
    )
    db.add_all([super_administrator, target])
    db.commit()
    active_user = {"user": super_administrator}

    app = FastAPI()
    app.include_router(users_router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: active_user["user"]
    app.dependency_overrides[get_db] = lambda: db

    with TestClient(app) as client:
        response = client.patch(
            f"/api/v1/users/{target.id}",
            json={"role": "administrator"},
        )

    assert response.status_code == 200
    assert target.role == UserRole.ADMINISTRATOR

    db.close()
    engine.dispose()
def test_administrator_has_admin_access_but_cannot_change_user_roles():
    engine = _database()
    db = Session(engine)
    administrator = User(
        email="administrator@example.test",
        full_name="Administrator",
        role=UserRole.ADMINISTRATOR,
    )
    target = User(
        email="user@example.test",
        full_name="Local User",
        role=UserRole.CUSTODIAN,
        password_hash=hash_password("OldPassword1!"),
    )
    db.add_all([administrator, target])
    db.commit()
    active_user = {"user": administrator}

    app = FastAPI()
    app.include_router(users_router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: active_user["user"]
    app.dependency_overrides[get_db] = lambda: db

    with TestClient(app) as client:
        reset = client.post(f"/api/v1/users/{target.id}/reset-password")
        role_change = client.patch(
            f"/api/v1/users/{target.id}",
            json={"role": "student"},
        )
        status_change = client.patch(
            f"/api/v1/users/{target.id}",
            json={"is_active": False},
        )

    assert reset.status_code == 200
    assert role_change.status_code == 403
    assert target.role == UserRole.CUSTODIAN
    assert status_change.status_code == 200
    assert target.is_active is False

    db.close()
    engine.dispose()


def test_super_administrator_can_assign_administrator_role():
    engine = _database()
    db = Session(engine)
    super_administrator = User(
        email="super-admin@example.test",
        full_name="Super Administrator",
        role=UserRole.SUPER_ADMIN,
    )
    target = User(
        email="user@example.test",
        full_name="Local User",
        role=UserRole.CUSTODIAN,
    )
    db.add_all([super_administrator, target])
    db.commit()
    active_user = {"user": super_administrator}

    app = FastAPI()
    app.include_router(users_router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: active_user["user"]
    app.dependency_overrides[get_db] = lambda: db

    with TestClient(app) as client:
        response = client.patch(
            f"/api/v1/users/{target.id}",
            json={"role": "administrator"},
        )

    assert response.status_code == 200
    assert target.role == UserRole.ADMINISTRATOR

    db.close()
    engine.dispose()
