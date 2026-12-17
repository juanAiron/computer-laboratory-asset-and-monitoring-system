from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import and_, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.features.assets.models import Asset, AssetStatus, Category
from app.features.borrow.models import Borrow, BorrowRequest, BorrowRequestStatus
from app.features.borrow.schemas import (
    BorrowAvailableAssetResponse,
    BorrowCreate,
    BorrowRequestCreate,
    BorrowRequestResponse,
    BorrowRequestReview,
    BorrowResponse,
)
from app.features.labs.models import LabReservation, LabReservationStatus
from app.features.users.models import User
from app.shared.audit import AuditLog


def _serialize_borrow(borrow: Borrow, asset: Asset, borrower: User) -> BorrowResponse:
    now = datetime.now(UTC)
    borrowed_at = _stored_datetime_utc(borrow.borrowed_at)
    due_at = _stored_datetime_utc(borrow.due_at)
    returned_at = _stored_datetime_utc(borrow.returned_at) if borrow.returned_at else None
    is_overdue = returned_at is None and due_at < now
    return BorrowResponse(
        id=borrow.id,
        asset_id=borrow.asset_id,
        asset_tag=asset.asset_tag,
        asset_name=asset.name,
        borrower_id=borrow.borrower_id,
        borrower_name=borrower.full_name,
        issued_by_id=borrow.issued_by_id,
        borrowed_at=borrowed_at,
        due_at=due_at,
        returned_at=returned_at,
        is_overdue=is_overdue,
        notes=borrow.notes,
    )


def _stored_datetime_utc(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def list_borrows(db: Session, active_only: bool = False, borrower_id: int | None = None) -> list[BorrowResponse]:
    stmt = (
        select(Borrow, Asset, User)
        .join(Asset, Borrow.asset_id == Asset.id)
        .join(User, Borrow.borrower_id == User.id)
        .order_by(Borrow.borrowed_at.desc())
    )
    if active_only:
        stmt = stmt.where(Borrow.returned_at.is_(None))
    if borrower_id:
        stmt = stmt.where(Borrow.borrower_id == borrower_id)

    rows = db.execute(stmt).all()
    return [_serialize_borrow(b, a, u) for b, a, u in rows]


def list_available_borrow_assets(db: Session) -> list[BorrowAvailableAssetResponse]:
    rows = db.execute(
        select(Asset, Category)
        .outerjoin(Category, Asset.category_id == Category.id)
        .where(Asset.status == AssetStatus.AVAILABLE, Asset.deactivated_at.is_(None))
        .order_by(Asset.name)
    ).all()
    return [
        BorrowAvailableAssetResponse(
            id=asset.id,
            asset_tag=asset.asset_tag,
            name=asset.name,
            category_name=category.name if category else None,
            image_url=asset.image_url,
        )
        for asset, category in rows
    ]


def _serialize_borrow_request(
    request: BorrowRequest,
    asset: Asset,
    requester: User,
) -> BorrowRequestResponse:
    return BorrowRequestResponse(
        id=request.id,
        asset_id=asset.id,
        asset_tag=asset.asset_tag,
        asset_name=asset.name,
        requester_id=requester.id,
        requester_name=requester.full_name,
        reservation_id=request.reservation_id,
        requested_due_at=_stored_datetime_utc(request.requested_due_at),
        reason=request.reason,
        status=request.status,
        reviewed_by_id=request.reviewed_by_id,
        review_note=request.review_note,
        reviewed_at=(
            _stored_datetime_utc(request.reviewed_at)
            if request.reviewed_at
            else None
        ),
        borrow_id=request.borrow_id,
        created_at=_stored_datetime_utc(request.created_at),
    )


def _borrow_request_rows(
    db: Session,
    requester_id: int | None = None,
    status_filter: BorrowRequestStatus | None = None,
) -> list[BorrowRequestResponse]:
    query = (
        select(BorrowRequest, Asset, User)
        .join(Asset, BorrowRequest.asset_id == Asset.id)
        .join(User, BorrowRequest.requester_id == User.id)
        .order_by(BorrowRequest.created_at.desc())
    )
    if requester_id is not None:
        query = query.where(BorrowRequest.requester_id == requester_id)
    if status_filter is not None:
        query = query.where(BorrowRequest.status == status_filter)
    rows = db.execute(query).all()
    return [_serialize_borrow_request(request, asset, requester) for request, asset, requester in rows]


def list_my_borrow_requests(db: Session, requester_id: int) -> list[BorrowRequestResponse]:
    return _borrow_request_rows(db, requester_id=requester_id)


def list_borrow_requests(
    db: Session,
    status_filter: BorrowRequestStatus | None = None,
) -> list[BorrowRequestResponse]:
    return _borrow_request_rows(db, status_filter=status_filter)


def create_borrow_request(
    db: Session,
    payload: BorrowRequestCreate,
    requester: User,
) -> BorrowRequestResponse:
    asset = db.scalar(
        select(Asset)
        .where(Asset.id == payload.asset_id, Asset.deactivated_at.is_(None))
        .with_for_update()
    )
    if not asset:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active asset not found")
    if asset.status != AssetStatus.AVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This item is no longer available to request.",
        )
    if payload.requested_due_at.tzinfo is None or payload.requested_due_at.utcoffset() is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The requested return time must include a timezone.",
        )
    requested_due_at = _stored_datetime_utc(payload.requested_due_at)
    if requested_due_at <= datetime.now(UTC):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The requested return time must be in the future.",
        )
    if db.scalar(
        select(BorrowRequest.id).where(
            BorrowRequest.asset_id == asset.id,
            BorrowRequest.status == BorrowRequestStatus.PENDING,
        )
    ) is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This item already has a pending borrow request.",
        )

    if payload.reservation_id is not None:
        reservation = db.get(LabReservation, payload.reservation_id)
        if (
            not reservation
            or reservation.instructor_id != requester.id
            or reservation.status != LabReservationStatus.APPROVED
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Choose one of your approved lab reservations.",
            )
        if requested_due_at < _stored_datetime_utc(reservation.end_at):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="The item return time must be after the selected lab reservation.",
            )

    request = BorrowRequest(
        asset_id=asset.id,
        requester_id=requester.id,
        reservation_id=payload.reservation_id,
        requested_due_at=requested_due_at,
        reason=payload.reason.strip(),
    )
    db.add(request)
    db.flush()
    db.add(
        AuditLog(
            actor_id=requester.id,
            action="BORROW_REQUESTED",
            entity_type="borrow_request",
            entity_id=request.id,
            details=f"Requested {asset.asset_tag or asset.name}",
        )
    )
    db.commit()
    db.refresh(request)
    return _serialize_borrow_request(request, asset, requester)


def list_borrow_history(db: Session) -> list[dict]:
    rows = db.execute(
        select(AuditLog, User.full_name, User.role)
        .outerjoin(User, AuditLog.actor_id == User.id)
        .where(
            or_(
                and_(
                    AuditLog.entity_type == "borrow_request",
                    AuditLog.action.like("BORROW_REQUEST_%"),
                ),
                and_(
                    AuditLog.entity_type == "borrow",
                    AuditLog.action.in_(("ASSET_CHECKED_OUT", "ASSET_RETURNED")),
                ),
            )
        )
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
    ).all()
    return [
        {
            "id": audit.id,
            "action": audit.action,
            "actor_name": actor_name,
            "actor_role": actor_role.value if actor_role else None,
            "entity_type": audit.entity_type,
            "entity_id": audit.entity_id,
            "details": audit.details,
            "created_at": audit.created_at,
        }
        for audit, actor_name, actor_role in rows
    ]


def review_borrow_request(
    db: Session,
    request_id: int,
    payload: BorrowRequestReview,
    reviewer: User,
) -> BorrowRequestResponse:
    request = db.scalar(
        select(BorrowRequest)
        .where(BorrowRequest.id == request_id)
        .with_for_update()
    )
    if not request:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Borrow request not found")
    if request.status != BorrowRequestStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only pending borrow requests can be reviewed.",
        )

    asset = db.scalar(
        select(Asset)
        .where(Asset.id == request.asset_id)
        .with_for_update()
    )
    requester = db.get(User, request.requester_id)
    if not asset or not requester or not requester.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Borrow request details not found")
    if payload.decision == "approve":
        if asset.deactivated_at is not None or asset.status != AssetStatus.AVAILABLE:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This item is no longer available to issue.",
            )
        if request.reservation_id is not None:
            reservation = db.get(LabReservation, request.reservation_id)
            if not reservation or reservation.status != LabReservationStatus.APPROVED:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="The linked lab reservation is no longer approved.",
                )
        borrow = Borrow(
            asset_id=asset.id,
            borrower_id=requester.id,
            issued_by_id=reviewer.id,
            due_at=_stored_datetime_utc(request.requested_due_at),
            notes=request.reason,
        )
        asset.status = AssetStatus.BORROWED
        db.add(borrow)
        try:
            db.flush()
        except IntegrityError as error:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This item has already been issued to another borrower.",
            ) from error
        request.borrow_id = borrow.id

    request.status = (
        BorrowRequestStatus.APPROVED
        if payload.decision == "approve"
        else BorrowRequestStatus.DENIED
    )
    request.reviewed_by_id = reviewer.id
    request.review_note = payload.note.strip() if payload.note and payload.note.strip() else None
    request.reviewed_at = datetime.now(UTC)
    db.add(
        AuditLog(
            actor_id=reviewer.id,
            action=f"BORROW_REQUEST_{request.status.value.upper()}",
            entity_type="borrow_request",
            entity_id=request.id,
            details=f"{request.status.value.title()} request for {asset.asset_tag or asset.name}",
        )
    )
    db.commit()
    db.refresh(request)
    return _serialize_borrow_request(request, asset, requester)


def cancel_borrow_request(
    db: Session,
    request_id: int,
    requester: User,
) -> BorrowRequestResponse:
    request = db.scalar(
        select(BorrowRequest)
        .where(
            BorrowRequest.id == request_id,
            BorrowRequest.requester_id == requester.id,
        )
        .with_for_update()
    )
    if not request:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Borrow request not found")
    if request.status != BorrowRequestStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only pending borrow requests can be cancelled.",
        )

    request.status = BorrowRequestStatus.CANCELLED
    asset = db.get(Asset, request.asset_id)
    db.add(
        AuditLog(
            actor_id=requester.id,
            action="BORROW_REQUEST_CANCELLED",
            entity_type="borrow_request",
            entity_id=request.id,
            details="Requester cancelled a borrow request.",
        )
    )
    db.commit()
    db.refresh(request)
    return _serialize_borrow_request(request, asset, requester)


def checkout_asset(db: Session, payload: BorrowCreate, custodian: User) -> BorrowResponse:
    asset = db.get(Asset, payload.asset_id)
    if not asset or asset.deactivated_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Asset not found")

    if asset.status != AssetStatus.AVAILABLE:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Asset '{asset.asset_tag or asset.name}' is currently {asset.status.value} and cannot be borrowed",
        )

    borrower = db.get(User, payload.borrower_id)
    if not borrower or not borrower.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active borrower account not found")

    borrow = Borrow(
        asset_id=asset.id,
        borrower_id=borrower.id,
        issued_by_id=custodian.id,
        due_at=payload.due_at,
        notes=payload.notes,
    )
    asset.status = AssetStatus.BORROWED
    db.add(borrow)

    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Asset already has an active borrow record")

    db.add(
        AuditLog(
            actor_id=custodian.id,
            action="ASSET_CHECKED_OUT",
            entity_type="borrow",
            entity_id=borrow.id,
            details=f"Issued {asset.asset_tag or asset.name} to {borrower.email}",
        )
    )
    db.commit()
    db.refresh(borrow)
    return _serialize_borrow(borrow, asset, borrower)


def return_asset(db: Session, borrow_id: int, notes: str | None, custodian: User) -> BorrowResponse:
    borrow = db.get(Borrow, borrow_id)
    if not borrow or borrow.returned_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Open borrow record not found")

    asset = db.get(Asset, borrow.asset_id)
    borrower = db.get(User, borrow.borrower_id)

    borrow.returned_at = datetime.now(UTC)
    if notes:
        borrow.notes = f"{borrow.notes or ''} | Return note: {notes}".strip(" |")
    if asset:
        asset.status = AssetStatus.AVAILABLE

    db.add(
        AuditLog(
            actor_id=custodian.id,
            action="ASSET_RETURNED",
            entity_type="borrow",
            entity_id=borrow.id,
            details=f"Returned {asset.asset_tag if asset else borrow.asset_id}",
        )
    )
    db.commit()
    db.refresh(borrow)
    return _serialize_borrow(borrow, asset, borrower)