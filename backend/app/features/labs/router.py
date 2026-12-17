from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user, require_role
from app.db.session import get_db
from app.features.labs import service
from app.features.labs.models import LabReservationStatus
from app.features.labs.schemas import (
    LabReservationCreate,
    LabReservationHistoryResponse,
    LabReservationResponse,
    LabReservationReview,
    LabRoomCreate,
    LabRoomDetailResponse,
    LabRoomResponse,
    LabStationCreate,
    StationOccupancyOut,
)
from app.features.users.models import User, UserRole

router = APIRouter(prefix="/labs", tags=["Laboratories"])


@router.get("", response_model=list[LabRoomResponse])
def list_labs(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.list_labs(db)


@router.get("/reservations/my", response_model=list[LabReservationResponse])
def list_my_reservations(
    current_user: User = Depends(require_role(UserRole.INSTRUCTOR, UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return service.list_my_lab_reservations(db, current_user.id)


@router.post("/reservations", response_model=LabReservationResponse, status_code=201)
def create_lab_reservation(
    payload: LabReservationCreate,
    current_user: User = Depends(require_role(UserRole.INSTRUCTOR, UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return service.create_lab_reservation(db, payload, current_user)


@router.post("/reservations/{reservation_id}/cancel", response_model=LabReservationResponse)
def cancel_lab_reservation(
    reservation_id: int,
    current_user: User = Depends(require_role(UserRole.INSTRUCTOR, UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return service.cancel_lab_reservation(db, reservation_id, current_user)


@router.get("/reservations/requests", response_model=list[LabReservationResponse])
def list_lab_reservation_requests(
    status_filter: LabReservationStatus | None = None,
    _: User = Depends(
        require_role(UserRole.TRIL_ADMIN, UserRole.DEPT_HEAD, UserRole.CUSTODIAN)
    ),
    db: Session = Depends(get_db),
):
    return service.list_lab_reservation_requests(db, status_filter)


@router.get(
    "/reservations/history",
    response_model=list[LabReservationHistoryResponse],
)
def list_lab_reservation_history(
    _: User = Depends(
        require_role(UserRole.TRIL_ADMIN, UserRole.DEPT_HEAD, UserRole.CUSTODIAN)
    ),
    db: Session = Depends(get_db),
):
    return service.list_lab_reservation_history(db)


@router.post(
    "/reservations/{reservation_id}/review",
    response_model=LabReservationResponse,
)
def review_lab_reservation(
    reservation_id: int,
    payload: LabReservationReview,
    current_user: User = Depends(require_role(UserRole.TRIL_ADMIN, UserRole.CUSTODIAN)),
    db: Session = Depends(get_db),
):
    return service.review_lab_reservation(db, reservation_id, payload, current_user)


@router.post("", response_model=LabRoomResponse, status_code=201)
def create_lab(
    payload: LabRoomCreate,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    return service.create_lab(db, payload, current_user)


@router.delete("/{lab_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_lab(
    lab_id: int,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
) -> None:
    service.delete_lab(db, lab_id, current_user)


@router.get("/{lab_id}/seat-map", response_model=LabRoomDetailResponse)
def get_lab_seat_map(
    lab_id: int,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.get_lab_seat_map(db, lab_id)


@router.post("/{lab_id}/stations", response_model=StationOccupancyOut, status_code=201)
def add_station(
    lab_id: int,
    payload: LabStationCreate,
    current_user: User = Depends(require_role(UserRole.TRIL_ADMIN, UserRole.CUSTODIAN)),
    db: Session = Depends(get_db),
):
    station = service.create_station(db, lab_id, payload, current_user)
    return StationOccupancyOut(
        id=station.id,
        station_number=station.station_number,
        qr_code=station.qr_code,
        is_operational=station.is_operational,
        status="available" if station.is_operational else "offline",
    )