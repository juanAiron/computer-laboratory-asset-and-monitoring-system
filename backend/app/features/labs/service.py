import re
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from app.features.assets.models import Asset
from app.features.borrow.models import BorrowRequest
from app.features.consumables.models import Consumable
from app.features.counts.models import CountItem, InventoryCount
from app.features.labs.models import (
    LabReservation,
    LabReservationStatus,
    LabRoom,
    LabStation,
)
from app.features.labs.schemas import (
    LabReservationCreate,
    LabReservationResponse,
    LabReservationReview,
    LabRoomCreate,
    LabRoomDetailResponse,
    LabStationCreate,
    StationOccupancyOut,
)
from app.features.repairs.models import RepairTicket
from app.features.sessions.models import ClassSchedule, LabSession, StationLog
from app.features.users.models import User, UserRole
from app.shared.audit import AuditLog

SCHEDULE_ROOM_CODE_PATTERN = re.compile(r"D[0-9]{3}(?:-[A-Z0-9]{1,6})?")
RESERVATION_TIMEZONE = ZoneInfo("Asia/Manila")
MAX_PENDING_STUDENT_RESERVATIONS = 2


def _role_display_name(role: UserRole) -> str:
    return role.display_name


def list_labs(db: Session) -> list[LabRoom]:
    return list(db.scalars(select(LabRoom).where(LabRoom.is_active.is_(True)).order_by(LabRoom.code)).all())


def _serialize_lab_reservation(
    reservation: LabReservation,
    lab: LabRoom,
    requester: User,
) -> LabReservationResponse:
    return LabReservationResponse(
        id=reservation.id,
        lab_room_id=lab.id,
        lab_code=lab.code,
        lab_name=lab.name,
        instructor_id=requester.id,
        instructor_name=requester.full_name,
        requester_id=requester.id,
        requester_name=requester.full_name,
        requester_role=requester.role,
        start_at=_stored_datetime_utc(reservation.start_at),
        end_at=_stored_datetime_utc(reservation.end_at),
        course_name=reservation.course_name,
        purpose=reservation.purpose,
        activity_type=reservation.activity_type,
        department=reservation.department,
        endorser_name=reservation.endorser_name,
        equipment_brought=reservation.equipment_brought,
        remarks=reservation.remarks,
        participants=reservation.participants,
        attendee_count=reservation.attendee_count,
        status=reservation.status,
        reviewed_by_id=reservation.reviewed_by_id,
        review_note=reservation.review_note,
        reviewed_at=(
            _stored_datetime_utc(reservation.reviewed_at)
            if reservation.reviewed_at
            else None
        ),
        created_at=_stored_datetime_utc(reservation.created_at),
    )


def _stored_datetime_utc(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _normalize_reservation_datetime(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Reservation times must include a timezone.",
        )
    return _stored_datetime_utc(value)


def _validate_reservation_slot(
    db: Session,
    lab: LabRoom,
    start_at: datetime,
    end_at: datetime,
    exclude_reservation_id: int | None = None,
) -> None:
    now = datetime.now(UTC)
    if start_at <= now:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Reservation must start in the future.",
        )
    if end_at <= start_at:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Reservation end time must be after its start time.",
        )
    duration_minutes = (end_at - start_at).total_seconds() / 60
    if duration_minutes < 60 or duration_minutes > 150:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Reservation duration must be at least 1 hour and no more than 2 hours 30 minutes.",
        )

    local_start = start_at.astimezone(RESERVATION_TIMEZONE)
    local_end = end_at.astimezone(RESERVATION_TIMEZONE)
    if local_start.date() != local_end.date():
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="A lab reservation must start and end on the same day.",
        )

    schedule_conflict = db.scalar(
        select(ClassSchedule.id).where(
            ClassSchedule.room_code == lab.code,
            ClassSchedule.day_of_week == local_start.weekday(),
            ClassSchedule.start_time < local_end.time().replace(tzinfo=None),
            ClassSchedule.end_time > local_start.time().replace(tzinfo=None),
        )
    )
    if schedule_conflict is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The lab has a scheduled class during that time.",
        )

    reservation_query = select(LabReservation.id).where(
        LabReservation.lab_room_id == lab.id,
        LabReservation.status.in_(
            (LabReservationStatus.PENDING, LabReservationStatus.APPROVED)
        ),
        LabReservation.start_at < end_at,
        LabReservation.end_at > start_at,
    )
    if exclude_reservation_id is not None:
        reservation_query = reservation_query.where(LabReservation.id != exclude_reservation_id)
    if db.scalar(reservation_query) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="The lab already has a pending or approved reservation during that time.",
        )


def create_lab_reservation(
    db: Session,
    payload: LabReservationCreate,
    requester: User,
) -> LabReservationResponse:
    start_at = _normalize_reservation_datetime(payload.start_at)
    end_at = _normalize_reservation_datetime(payload.end_at)
    course_name = payload.course_name.strip()
    purpose = payload.purpose.strip()
    department = payload.department.strip()
    endorser_name = payload.endorser_name.strip()
    equipment_brought = payload.equipment_brought.strip() or "None"
    remarks = payload.remarks.strip()
    participants = [
        {
            "id_number": participant.id_number.strip(),
            "name": participant.name.strip(),
        }
        for participant in payload.participants
    ]
    if (
        len(course_name) < 2
        or len(purpose) < 5
        or len(department) < 2
        or len(endorser_name) < 2
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=(
                "Course and year, activity details, department, and endorser are required."
            ),
        )
    if any(not participant["id_number"] or not participant["name"] for participant in participants):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Each participant must include an ID number and name.",
        )
    if requester.role == UserRole.STUDENT:
        if not participants:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Student requests must include at least one participant.",
            )
        if payload.attendee_count is not None and payload.attendee_count != len(participants):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Attendee count must match the participant list.",
            )
        db.scalar(
            select(User.id)
            .where(User.id == requester.id)
            .with_for_update()
        )
        pending_count = db.scalar(
            select(func.count(LabReservation.id)).where(
                LabReservation.instructor_id == requester.id,
                LabReservation.status == LabReservationStatus.PENDING,
            )
        ) or 0
        if pending_count >= MAX_PENDING_STUDENT_RESERVATIONS:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "Students may have up to two pending lab reservations. "
                    "Wait for approval before submitting another reservation."
                ),
            )
        attendee_count = len(participants)
    else:
        if participants:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Only student requests may include participant details.",
            )
        if payload.attendee_count is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Attendee count is required.",
            )
        attendee_count = payload.attendee_count

    lab = db.scalar(
        select(LabRoom)
        .where(LabRoom.id == payload.lab_room_id, LabRoom.is_active.is_(True))
        .with_for_update()
    )
    if not lab:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active lab not found")
    if attendee_count > lab.capacity:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Attendee count exceeds this lab's capacity of {lab.capacity}.",
        )

    _validate_reservation_slot(db, lab, start_at, end_at)
    reservation = LabReservation(
        lab_room_id=lab.id,
        instructor_id=requester.id,
        start_at=start_at,
        end_at=end_at,
        course_name=course_name,
        purpose=purpose,
        activity_type=payload.activity_type,
        department=department,
        endorser_name=endorser_name,
        equipment_brought=equipment_brought,
        remarks=remarks,
        participants=participants,
        attendee_count=attendee_count,
    )
    db.add(reservation)
    db.flush()
    db.add(
        AuditLog(
            actor_id=requester.id,
            action="LAB_RESERVATION_REQUESTED",
            entity_type="lab_reservation",
            entity_id=reservation.id,
            details=(
                f"{_role_display_name(requester.role)} requested {lab.code} for {course_name}"
            ),
        )
    )
    db.commit()
    db.refresh(reservation)
    return _serialize_lab_reservation(reservation, lab, requester)


def list_my_lab_reservations(db: Session, requester_id: int) -> list[LabReservationResponse]:
    rows = db.execute(
        select(LabReservation, LabRoom, User)
        .join(LabRoom, LabReservation.lab_room_id == LabRoom.id)
        .join(User, LabReservation.instructor_id == User.id)
        .where(LabReservation.instructor_id == requester_id)
        .order_by(LabReservation.start_at.desc())
    ).all()
    return [
        _serialize_lab_reservation(reservation, lab, requester)
        for reservation, lab, requester in rows
    ]


def list_lab_reservation_requests(
    db: Session,
    status_filter: LabReservationStatus | None = None,
) -> list[LabReservationResponse]:
    query = (
        select(LabReservation, LabRoom, User)
        .join(LabRoom, LabReservation.lab_room_id == LabRoom.id)
        .join(User, LabReservation.instructor_id == User.id)
        .order_by(LabReservation.start_at.asc())
    )
    if status_filter is not None:
        query = query.where(LabReservation.status == status_filter)
    rows = db.execute(query).all()
    return [
        _serialize_lab_reservation(reservation, lab, requester)
        for reservation, lab, requester in rows
    ]


def list_lab_reservation_history(db: Session) -> list[dict]:
    rows = db.execute(
        select(AuditLog, User.full_name, User.role)
        .outerjoin(User, AuditLog.actor_id == User.id)
        .where(
            AuditLog.entity_type == "lab_reservation",
            AuditLog.action.like("LAB_RESERVATION_%"),
        )
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
    ).all()
    return [
        {
            "id": audit.id,
            "action": audit.action,
            "actor_name": actor_name,
            "actor_role": actor_role,
            "entity_id": audit.entity_id,
            "details": audit.details,
            "created_at": audit.created_at,
        }
        for audit, actor_name, actor_role in rows
    ]


def review_lab_reservation(
    db: Session,
    reservation_id: int,
    payload: LabReservationReview,
    reviewer: User,
) -> LabReservationResponse:
    reservation = db.scalar(
        select(LabReservation)
        .where(LabReservation.id == reservation_id)
        .with_for_update()
    )
    if not reservation:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reservation not found")
    if reservation.status != LabReservationStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only pending reservations can be reviewed.",
        )

    lab = db.get(LabRoom, reservation.lab_room_id)
    requester = db.get(User, reservation.instructor_id)
    if not lab or not requester:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reservation details not found")
    if payload.decision == "approve":
        _validate_reservation_slot(
            db,
            lab,
            _stored_datetime_utc(reservation.start_at),
            _stored_datetime_utc(reservation.end_at),
            exclude_reservation_id=reservation.id,
        )
        if reservation.attendee_count > lab.capacity:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The requested attendee count now exceeds the lab capacity.",
            )

    reservation.status = (
        LabReservationStatus.APPROVED
        if payload.decision == "approve"
        else LabReservationStatus.DENIED
    )
    reservation.reviewed_by_id = reviewer.id
    reservation.review_note = payload.note.strip() if payload.note and payload.note.strip() else None
    reservation.reviewed_at = datetime.now(UTC)
    db.add(
        AuditLog(
            actor_id=reviewer.id,
            action=f"LAB_RESERVATION_{reservation.status.value.upper()}",
            entity_type="lab_reservation",
            entity_id=reservation.id,
            details=f"{reservation.status.value.title()} lab reservation for {lab.code}",
        )
    )
    db.commit()
    db.refresh(reservation)
    return _serialize_lab_reservation(reservation, lab, requester)


def cancel_lab_reservation(
    db: Session,
    reservation_id: int,
    requester: User,
) -> LabReservationResponse:
    reservation = db.scalar(
        select(LabReservation)
        .where(
            LabReservation.id == reservation_id,
            LabReservation.instructor_id == requester.id,
        )
        .with_for_update()
    )
    if not reservation:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reservation not found")
    if reservation.status not in (LabReservationStatus.PENDING, LabReservationStatus.APPROVED):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This reservation can no longer be cancelled.",
        )
    if _stored_datetime_utc(reservation.start_at) <= datetime.now(UTC):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A reservation cannot be cancelled after it has started.",
        )

    reservation.status = LabReservationStatus.CANCELLED
    db.add(
        AuditLog(
            actor_id=requester.id,
            action="LAB_RESERVATION_CANCELLED",
            entity_type="lab_reservation",
            entity_id=reservation.id,
            details=f"{_role_display_name(requester.role)} cancelled a lab reservation.",
        )
    )
    lab = db.get(LabRoom, reservation.lab_room_id)
    db.commit()
    db.refresh(reservation)
    return _serialize_lab_reservation(reservation, lab, requester)


def create_lab(db: Session, payload: LabRoomCreate, actor: User) -> LabRoom:
    code = payload.code.strip().upper()
    name = payload.name.strip()
    if not SCHEDULE_ROOM_CODE_PATTERN.fullmatch(code):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Room code must use the format D### or D###-suffix.",
        )
    if not name:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Room name is required")
    if db.scalar(select(LabRoom).where(LabRoom.code == code)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Lab room code already exists")

    lab = LabRoom(
        code=code,
        name=name,
        schedule_button_label=(
            payload.schedule_button_label.strip()
            if payload.schedule_button_label and payload.schedule_button_label.strip()
            else code
        ),
        building=payload.building.strip() if payload.building and payload.building.strip() else None,
        capacity=payload.capacity,
    )
    db.add(lab)
    db.flush()

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="LAB_CREATED",
            entity_type="lab_room",
            entity_id=lab.id,
            details=f"Created lab {lab.code}",
        )
    )
    db.commit()
    db.refresh(lab)
    return lab


def delete_lab(db: Session, lab_id: int, actor: User) -> None:
    lab = db.get(LabRoom, lab_id)
    if not lab:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lab room not found")

    station_ids = list(
        db.scalars(
            select(LabStation.id).where(LabStation.lab_room_id == lab.id)
        ).all()
    )
    reservation_ids = list(
        db.scalars(
            select(LabReservation.id).where(LabReservation.lab_room_id == lab.id)
        ).all()
    )
    session_ids = list(
        db.scalars(
            select(LabSession.id).where(LabSession.lab_room_id == lab.id)
        ).all()
    )
    count_ids = list(
        db.scalars(
            select(InventoryCount.id).where(InventoryCount.lab_room_id == lab.id)
        ).all()
    )

    if station_ids:
        db.execute(
            update(Asset)
            .where(Asset.station_id.in_(station_ids))
            .values(station_id=None)
        )
        db.execute(
            update(RepairTicket)
            .where(RepairTicket.station_id.in_(station_ids))
            .values(station_id=None)
        )
        db.execute(
            delete(StationLog).where(StationLog.station_id.in_(station_ids))
        )
        db.execute(
            delete(LabStation).where(LabStation.id.in_(station_ids))
        )

    db.execute(
        update(Asset)
        .where(Asset.lab_room_id == lab.id)
        .values(lab_room_id=None)
    )
    db.execute(
        update(Consumable)
        .where(Consumable.lab_room_id == lab.id)
        .values(lab_room_id=None)
    )

    if reservation_ids:
        db.execute(
            update(BorrowRequest)
            .where(BorrowRequest.reservation_id.in_(reservation_ids))
            .values(reservation_id=None)
        )
        db.execute(
            delete(LabReservation).where(LabReservation.id.in_(reservation_ids))
        )

    if session_ids:
        db.execute(
            delete(StationLog).where(StationLog.session_id.in_(session_ids))
        )
        db.execute(delete(LabSession).where(LabSession.id.in_(session_ids)))

    if count_ids:
        db.execute(delete(CountItem).where(CountItem.count_id.in_(count_ids)))
        db.execute(
            delete(InventoryCount).where(InventoryCount.id.in_(count_ids))
        )

    db.execute(
        delete(ClassSchedule).where(ClassSchedule.room_code == lab.code)
    )
    db.add(
        AuditLog(
            actor_id=actor.id,
            action="LAB_DELETED",
            entity_type="lab_room",
            entity_id=lab.id,
            details=f"Deleted lab {lab.code} and its room-specific records",
        )
    )
    db.delete(lab)
    db.commit()


def create_station(db: Session, lab_id: int, payload: LabStationCreate, actor: User) -> LabStation:
    lab = db.get(LabRoom, lab_id)
    if not lab:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lab room not found")

    station_num = payload.station_number.strip().upper()
    qr_code = (payload.qr_code or f"{lab.code}-{station_num}").strip().upper()

    if db.scalar(select(LabStation).where(LabStation.qr_code == qr_code)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Station QR code already exists")

    station = LabStation(
        lab_room_id=lab.id,
        station_number=station_num,
        qr_code=qr_code,
        is_operational=payload.is_operational,
    )
    db.add(station)
    db.flush()

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="STATION_CREATED",
            entity_type="lab_station",
            entity_id=station.id,
            details=f"Added {station_num} to {lab.code}",
        )
    )
    db.commit()
    db.refresh(station)
    return station


def get_lab_seat_map(db: Session, lab_id: int) -> LabRoomDetailResponse:
    lab = db.get(LabRoom, lab_id)
    if not lab:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Lab room not found")

    stations = list(
        db.scalars(
            select(LabStation)
            .where(LabStation.lab_room_id == lab_id)
            .order_by(LabStation.station_number.asc())
        ).all()
    )

    station_ids = [s.id for s in stations]
    active_logs = {}
    if station_ids:
        rows = db.execute(
            select(StationLog, User)
            .join(User, StationLog.student_id == User.id)
            .where(StationLog.station_id.in_(station_ids), StationLog.time_out.is_(None))
        ).all()
        for log, student in rows:
            active_logs[log.station_id] = (log, student)

    station_outs: list[StationOccupancyOut] = []
    for s in stations:
        if not s.is_operational:
            st_status = "offline"
            occ_name = None
            occ_id = None
            log_id = None
        elif s.id in active_logs:
            log, student = active_logs[s.id]
            st_status = "occupied"
            occ_name = student.full_name
            occ_id = student.id_number
            log_id = log.id
        else:
            st_status = "available"
            occ_name = None
            occ_id = None
            log_id = None

        station_outs.append(
            StationOccupancyOut(
                id=s.id,
                station_number=s.station_number,
                qr_code=s.qr_code,
                is_operational=s.is_operational,
                status=st_status,
                occupant_name=occ_name,
                occupant_id_number=occ_id,
                active_log_id=log_id,
            )
        )

    return LabRoomDetailResponse(
        id=lab.id,
        code=lab.code,
        name=lab.name,
        schedule_button_label=lab.schedule_button_label,
        building=lab.building,
        capacity=lab.capacity,
        is_active=lab.is_active,
        stations=station_outs,
    )