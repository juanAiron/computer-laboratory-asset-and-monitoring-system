from datetime import UTC, datetime, time, timedelta

from app.core.permissions import get_current_user
from app.db.base import Base
from app.db.session import get_db
from app.features.assets.models import Asset, AssetCondition, AssetStatus
from app.features.borrow.models import BorrowRequest, BorrowRequestStatus
from app.features.consumables.models import Consumable
from app.features.counts.models import CountItem, CountItemStatus, InventoryCount
from app.features.labs.models import (
    LabReservation,
    LabRoom,
    LabStation,
)
from app.features.labs.router import router as labs_router
from app.features.repairs.models import RepairTicket
from app.features.sessions.models import ClassSchedule, LabSession, StationLog
from app.features.users.models import User, UserRole
from app.shared.audit import AuditLog
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool


def _client_fixture():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _):
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(engine)
    db = Session(engine)
    admin = User(
        email="admin@example.test",
        full_name="Administrator",
        role=UserRole.SUPER_ADMIN,
    )
    student = User(
        email="student@example.test",
        full_name="Student",
        role=UserRole.STUDENT,
    )
    room = LabRoom(code="D522", name="Computer Laboratory 1")
    db.add_all([admin, student, room])
    db.flush()

    station = LabStation(
        lab_room_id=room.id,
        station_number="PC-01",
        qr_code="D522-PC-01",
    )
    asset = Asset(
        name="Lab PC",
        lab_room_id=room.id,
        station_id=station.id,
        status=AssetStatus.AVAILABLE,
        condition=AssetCondition.GOOD,
    )
    consumable = Consumable(name="HDMI cable", lab_room_id=room.id)
    db.add_all([station, asset, consumable])
    db.flush()

    reservation = LabReservation(
        lab_room_id=room.id,
        instructor_id=student.id,
        start_at=datetime.now(UTC) + timedelta(days=1),
        end_at=datetime.now(UTC) + timedelta(days=1, hours=1),
        course_name="IT 411",
        purpose="Programming lab",
        attendee_count=1,
    )
    lab_session = LabSession(lab_room_id=room.id)
    schedule = ClassSchedule(
        room_code=room.code,
        day_of_week=0,
        start_time=time(8),
        end_time=time(9),
        course_name="IT 411",
        schedule_group_id="test-schedule-group",
    )
    inventory_count = InventoryCount(
        lab_room_id=room.id,
        conducted_by_id=admin.id,
    )
    repair = RepairTicket(
        asset_id=asset.id,
        station_id=station.id,
        reported_by_id=admin.id,
        issue_description="Test repair",
    )
    db.add_all([reservation, lab_session, schedule, inventory_count, repair])
    db.flush()

    borrow_request = BorrowRequest(
        asset_id=asset.id,
        requester_id=student.id,
        reservation_id=reservation.id,
        requested_due_at=datetime.now(UTC) + timedelta(days=2),
        reason="Class activity",
        status=BorrowRequestStatus.PENDING,
    )
    station_log = StationLog(
        session_id=lab_session.id,
        station_id=station.id,
        student_id=student.id,
    )
    count_item = CountItem(
        count_id=inventory_count.id,
        asset_id=asset.id,
        status=CountItemStatus.FOUND,
    )
    db.add_all([borrow_request, station_log, count_item])
    db.commit()

    current_user = {"user": student}
    app = FastAPI()
    app.include_router(labs_router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: current_user["user"]
    app.dependency_overrides[get_db] = lambda: db
    return engine, db, TestClient(app), current_user, admin, room, station, asset, consumable, borrow_request, repair


def test_administrator_deletes_room_records_and_unassigns_inventory():
    (
        engine,
        db,
        client,
        current_user,
        admin,
        room,
        station,
        asset,
        consumable,
        borrow_request,
        repair,
    ) = _client_fixture()
    room_id = room.id
    station_id = station.id
    asset_id = asset.id
    consumable_id = consumable.id
    borrow_request_id = borrow_request.id
    repair_id = repair.id

    try:
        assert client.delete(f"/api/v1/labs/{room_id}").status_code == 403
        current_user["user"] = admin

        assert client.delete("/api/v1/labs/9999").status_code == 404
        response = client.delete(f"/api/v1/labs/{room_id}")

        assert response.status_code == 204
        assert db.get(LabRoom, room_id) is None
        assert db.get(LabStation, station_id) is None
        assert db.scalar(select(ClassSchedule).where(ClassSchedule.room_code == "D522")) is None
        assert db.scalar(select(LabReservation).where(LabReservation.lab_room_id == room_id)) is None
        assert db.scalar(select(LabSession).where(LabSession.lab_room_id == room_id)) is None
        assert db.scalar(select(StationLog).where(StationLog.station_id == station_id)) is None
        assert db.scalar(select(InventoryCount).where(InventoryCount.lab_room_id == room_id)) is None
        assert db.scalar(select(CountItem)) is None

        retained_asset = db.get(Asset, asset_id)
        assert retained_asset is not None
        assert retained_asset.lab_room_id is None
        assert retained_asset.station_id is None

        retained_consumable = db.get(Consumable, consumable_id)
        assert retained_consumable is not None
        assert retained_consumable.lab_room_id is None

        retained_request = db.get(BorrowRequest, borrow_request_id)
        assert retained_request is not None
        assert retained_request.reservation_id is None
        assert db.get(RepairTicket, repair_id).station_id is None
        assert db.scalar(
            select(AuditLog).where(
                AuditLog.action == "LAB_DELETED",
                AuditLog.entity_id == room_id,
            )
        )
    finally:
        db.close()
        Base.metadata.drop_all(engine)
        engine.dispose()
