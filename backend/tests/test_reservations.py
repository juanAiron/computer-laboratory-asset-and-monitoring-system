from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.core.permissions import get_current_user
from app.db.base import Base
from app.db.session import get_db
from app.features.assets.models import Asset, AssetCondition, AssetStatus
from app.features.borrow.router import router as borrow_router
from app.features.labs.models import LabRoom
from app.features.labs.router import router as labs_router
from app.features.sessions.models import ClassSchedule
from app.features.users.models import User, UserRole


def _iso_at(day_offset: int, hour: int, minute: int = 0) -> str:
    start = datetime.now(ZoneInfo("Asia/Manila")).replace(second=0, microsecond=0)
    start += timedelta(days=day_offset)
    return start.replace(hour=hour, minute=minute).isoformat()


def _reservation_payload(lab_id: int, day_offset: int = 7) -> dict:
    start = datetime.fromisoformat(_iso_at(day_offset, 10))
    end = start + timedelta(hours=2)
    return {
        "lab_room_id": lab_id,
        "start_at": start.isoformat(),
        "end_at": end.isoformat(),
        "course_name": "IT 411",
        "purpose": "Programming laboratory activity",
        "activity_type": "IT Project-related",
        "department": "IT/CS",
        "endorser_name": "Faculty Adviser",
        "equipment_brought": "Laptop and HDMI adapter",
        "remarks": "Please reserve a projector as well.",
        "participants": [],
        "attendee_count": 24,
    }


def _fixture():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    db = Session(engine)
    users = {
        role: User(
            email=f"{role.value}@example.test",
            full_name=role.value.replace("_", " ").title(),
            role=role,
        )
        for role in (
            UserRole.SUPER_ADMIN,
            UserRole.TRIL_ADMIN,
            UserRole.CUSTODIAN,
            UserRole.INSTRUCTOR,
            UserRole.STUDENT,
        )
    }
    lab = LabRoom(code="D522", name="Computer Laboratory 1", capacity=35)
    asset = Asset(
        asset_tag="PC-001",
        name="Portable projector",
        status=AssetStatus.AVAILABLE,
        condition=AssetCondition.GOOD,
    )
    db.add_all([*users.values(), lab, asset])
    db.commit()
    db.refresh(lab)
    db.refresh(asset)

    active_user = {"user": users[UserRole.INSTRUCTOR]}
    app = FastAPI()
    app.include_router(labs_router, prefix="/api/v1")
    app.include_router(borrow_router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: active_user["user"]
    app.dependency_overrides[get_db] = lambda: db
    return engine, db, TestClient(app), active_user, users, lab, asset


def test_instructor_can_request_and_track_lab_reservation():
    engine, db, client, active_user, users, lab, _ = _fixture()
    try:
        created = client.post(
            "/api/v1/labs/reservations",
            json=_reservation_payload(lab.id),
        )
        assert created.status_code == 201
        reservation = created.json()
        assert reservation["status"] == "pending"
        assert reservation["lab_code"] == lab.code
        assert reservation["requester_id"] == users[UserRole.INSTRUCTOR].id
        assert reservation["requester_role"] == UserRole.INSTRUCTOR.value
        assert reservation["instructor_id"] == users[UserRole.INSTRUCTOR].id
        assert reservation["remarks"] == "Please reserve a projector as well."
        assert reservation["start_at"].endswith(("Z", "+00:00"))

        assert client.get("/api/v1/labs/reservations/my").json()[0]["id"] == reservation["id"]

        active_user["user"] = users[UserRole.TRIL_ADMIN]
        pending = client.get(
            "/api/v1/labs/reservations/requests",
            params={"status_filter": "pending"},
        )
        assert pending.status_code == 200
        assert pending.json()[0]["id"] == reservation["id"]

        approved = client.post(
            f"/api/v1/labs/reservations/{reservation['id']}/review",
            json={"decision": "approve", "note": "Approved for the class."},
        )
        assert approved.status_code == 200
        assert approved.json()["status"] == "approved"
        assert approved.json()["review_note"] == "Approved for the class."

        history = client.get("/api/v1/labs/reservations/history")
        assert history.status_code == 200
        assert [event["action"] for event in history.json()] == [
            "LAB_RESERVATION_APPROVED",
            "LAB_RESERVATION_REQUESTED",
        ]
        assert history.json()[0]["actor_name"] == users[UserRole.TRIL_ADMIN].full_name
        assert history.json()[0]["entity_id"] == reservation["id"]
    finally:
        client.close()
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_lab_reservation_duration_must_be_between_one_and_two_and_a_half_hours():
    engine, db, client, _, _, lab, _ = _fixture()
    try:
        too_short = _reservation_payload(lab.id)
        too_short["end_at"] = (
            datetime.fromisoformat(too_short["start_at"]) + timedelta(minutes=59)
        ).isoformat()
        assert client.post(
            "/api/v1/labs/reservations",
            json=too_short,
        ).status_code == 422

        too_long = _reservation_payload(lab.id)
        too_long["end_at"] = (
            datetime.fromisoformat(too_long["start_at"]) + timedelta(minutes=151)
        ).isoformat()
        assert client.post(
            "/api/v1/labs/reservations",
            json=too_long,
        ).status_code == 422
    finally:
        db.close()
        engine.dispose()


def test_equipment_borrow_history_lists_request_and_review_activity():
    engine, db, client, active_user, users, _, asset = _fixture()
    try:
        requested = client.post(
            "/api/v1/borrow/requests",
            json={
                "asset_id": asset.id,
                "requested_due_at": (datetime.now(UTC) + timedelta(days=2)).isoformat(),
                "reason": "Need this item for class.",
            },
        )
        assert requested.status_code == 201

        active_user["user"] = users[UserRole.TRIL_ADMIN]
        reviewed = client.post(
            f"/api/v1/borrow/requests/{requested.json()['id']}/review",
            json={"decision": "approve"},
        )
        assert reviewed.status_code == 200

        history = client.get("/api/v1/borrow/history")
        assert history.status_code == 200
        assert [event["action"] for event in history.json()] == [
            "BORROW_REQUEST_APPROVED",
            "BORROW_REQUESTED",
        ]
        assert history.json()[0]["actor_name"] == users[UserRole.TRIL_ADMIN].full_name
        assert history.json()[0]["entity_type"] == "borrow_request"
    finally:
        client.close()
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_lab_reservations_reject_overlaps_and_scheduled_classes():
    engine, db, client, active_user, users, lab, _ = _fixture()
    try:
        first = client.post(
            "/api/v1/labs/reservations",
            json=_reservation_payload(lab.id),
        )
        assert first.status_code == 201

        overlap = _reservation_payload(lab.id)
        overlap["start_at"] = (
            datetime.fromisoformat(overlap["start_at"]) + timedelta(minutes=30)
        ).isoformat()
        overlap["end_at"] = (
            datetime.fromisoformat(overlap["end_at"]) + timedelta(minutes=30)
        ).isoformat()
        assert client.post("/api/v1/labs/reservations", json=overlap).status_code == 409

        active_user["user"] = users[UserRole.TRIL_ADMIN]
        client.post(
            f"/api/v1/labs/reservations/{first.json()['id']}/review",
            json={"decision": "deny"},
        )
        start = datetime.fromisoformat(_iso_at(8, 10))
        db.add(
            ClassSchedule(
                room_code=lab.code,
                day_of_week=start.weekday(),
                start_time=start.time().replace(tzinfo=None),
                end_time=(start + timedelta(hours=1)).time().replace(tzinfo=None),
                course_name="Scheduled course",
                schedule_group_id="test-group",
            )
        )
        db.commit()

        active_user["user"] = users[UserRole.INSTRUCTOR]
        scheduled = _reservation_payload(lab.id, day_offset=8)
        assert client.post("/api/v1/labs/reservations", json=scheduled).status_code == 409
    finally:
        client.close()
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_equipment_request_approval_issues_the_item_to_the_instructor():
    engine, db, client, active_user, users, lab, asset = _fixture()
    try:
        reservation = client.post(
            "/api/v1/labs/reservations",
            json=_reservation_payload(lab.id),
        )
        assert reservation.status_code == 201
        active_user["user"] = users[UserRole.CUSTODIAN]
        assert client.post(
            f"/api/v1/labs/reservations/{reservation.json()['id']}/review",
            json={"decision": "approve"},
        ).status_code == 200

        active_user["user"] = users[UserRole.INSTRUCTOR]
        available = client.get("/api/v1/borrow/available-assets")
        assert available.status_code == 200
        assert available.json()[0]["id"] == asset.id

        request = client.post(
            "/api/v1/borrow/requests",
            json={
                "asset_id": asset.id,
                "reservation_id": reservation.json()["id"],
                "requested_due_at": (
                    datetime.fromisoformat(reservation.json()["end_at"])
                    + timedelta(days=1)
                ).isoformat(),
                "reason": "Needed for the scheduled lab activity.",
            },
        )
        assert request.status_code == 201
        assert request.json()["status"] == "pending"

        active_user["user"] = users[UserRole.CUSTODIAN]
        approved = client.post(
            f"/api/v1/borrow/requests/{request.json()['id']}/review",
            json={"decision": "approve", "note": "Issued."},
        )
        assert approved.status_code == 200
        assert approved.json()["status"] == "approved"
        assert approved.json()["borrow_id"] is not None
        assert db.get(Asset, asset.id).status == AssetStatus.BORROWED

        active_user["user"] = users[UserRole.INSTRUCTOR]
        my_borrows = client.get("/api/v1/borrow/my")
        assert my_borrows.status_code == 200
        assert my_borrows.json()[0]["asset_id"] == asset.id
        assert my_borrows.json()[0]["is_overdue"] is False
    finally:
        client.close()
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_students_can_submit_lab_reservations_but_not_item_requests():
    engine, db, client, active_user, users, lab, asset = _fixture()
    try:
        active_user["user"] = users[UserRole.STUDENT]
        missing_participants = client.post(
            "/api/v1/labs/reservations",
            json=_reservation_payload(lab.id, day_offset=8),
        )
        assert missing_participants.status_code == 422

        invalid_participant_id_payload = _reservation_payload(lab.id)
        invalid_participant_id_payload["participants"] = [
            {"id_number": "2026AB1", "name": "Student One"},
        ]
        invalid_participant_id_payload["attendee_count"] = 1
        invalid_participant_id = client.post(
            "/api/v1/labs/reservations",
            json=invalid_participant_id_payload,
        )
        assert invalid_participant_id.status_code == 422

        student_payload = _reservation_payload(lab.id)
        student_payload["participants"] = [
            {"id_number": "2026001", "name": "Student One"},
            {"id_number": "2026002", "name": "Student Two"},
        ]
        student_payload["attendee_count"] = 2
        student_payload["equipment_brought"] = ""
        reservation = client.post(
            "/api/v1/labs/reservations",
            json=student_payload,
        )
        assert reservation.status_code == 201
        assert reservation.json()["requester_role"] == UserRole.STUDENT.value
        assert reservation.json()["participants"] == student_payload["participants"]
        assert reservation.json()["department"] == "IT/CS"
        assert reservation.json()["activity_type"] == "IT Project-related"
        assert reservation.json()["equipment_brought"] == "None"
        my_reservations = client.get("/api/v1/labs/reservations/my").json()
        assert my_reservations[0]["id"] == reservation.json()["id"]
        active_user["user"] = users[UserRole.CUSTODIAN]
        staff_queue = client.get("/api/v1/labs/reservations/requests")
        assert staff_queue.status_code == 200
        assert staff_queue.json()[0]["requester_role"] == UserRole.STUDENT.value

        active_user["user"] = users[UserRole.STUDENT]
        cancelled = client.post(
            f"/api/v1/labs/reservations/{reservation.json()['id']}/cancel"
        )
        assert cancelled.status_code == 200
        assert cancelled.json()["status"] == "cancelled"

        assert client.post(
            "/api/v1/borrow/requests",
            json={
                "asset_id": asset.id,
                "requested_due_at": (
                    datetime.now(UTC) + timedelta(days=1)
                ).isoformat(),
                "reason": "Need this item for class.",
            },
        ).status_code == 403
    finally:
        client.close()
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


def test_students_can_have_at_most_two_pending_lab_reservations():
    engine, db, client, active_user, users, lab, _ = _fixture()
    try:
        active_user["user"] = users[UserRole.STUDENT]
        payloads = []
        for day_offset in (7, 8, 9):
            payload = _reservation_payload(lab.id, day_offset=day_offset)
            payload["participants"] = [
                {"id_number": "2026001", "name": "Student One"},
            ]
            payload["attendee_count"] = 1
            payloads.append(payload)

        first = client.post("/api/v1/labs/reservations", json=payloads[0])
        second = client.post("/api/v1/labs/reservations", json=payloads[1])
        assert first.status_code == 201
        assert second.status_code == 201

        blocked = client.post("/api/v1/labs/reservations", json=payloads[2])
        assert blocked.status_code == 409
        assert "up to two pending" in blocked.json()["detail"]

        active_user["user"] = users[UserRole.TRIL_ADMIN]
        approved = client.post(
            f"/api/v1/labs/reservations/{first.json()['id']}/review",
            json={"decision": "approve"},
        )
        assert approved.status_code == 200

        active_user["user"] = users[UserRole.STUDENT]
        allowed = client.post("/api/v1/labs/reservations", json=payloads[2])
        assert allowed.status_code == 201
    finally:
        client.close()
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()
