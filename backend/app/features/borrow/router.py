from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user, require_role
from app.db.session import get_db
from app.features.borrow import service
from app.features.borrow.models import BorrowRequestStatus
from app.features.borrow.schemas import (
    BorrowAvailableAssetResponse,
    BorrowCreate,
    BorrowHistoryResponse,
    BorrowRequestCreate,
    BorrowRequestResponse,
    BorrowRequestReview,
    BorrowResponse,
    BorrowReturn,
)
from app.features.users.models import User, UserRole

router = APIRouter(prefix="/borrow", tags=["Equipment Borrowing"])


@router.get("", response_model=list[BorrowResponse])
def list_borrows(
    active_only: bool = False,
    _: User = Depends(require_role(UserRole.TRIL_ADMIN, UserRole.DEPT_HEAD, UserRole.CUSTODIAN)),
    db: Session = Depends(get_db),
):
    return service.list_borrows(db, active_only=active_only)


@router.get("/my", response_model=list[BorrowResponse])
def my_borrows(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.list_borrows(db, borrower_id=current_user.id)


@router.get("/available-assets", response_model=list[BorrowAvailableAssetResponse])
def list_available_borrow_assets(
    _: User = Depends(require_role(UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
):
    return service.list_available_borrow_assets(db)


@router.get("/requests/my", response_model=list[BorrowRequestResponse])
def list_my_borrow_requests(
    current_user: User = Depends(require_role(UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
):
    return service.list_my_borrow_requests(db, current_user.id)


@router.post("/requests", response_model=BorrowRequestResponse, status_code=201)
def create_borrow_request(
    payload: BorrowRequestCreate,
    current_user: User = Depends(require_role(UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
):
    return service.create_borrow_request(db, payload, current_user)


@router.post("/requests/{request_id}/cancel", response_model=BorrowRequestResponse)
def cancel_borrow_request(
    request_id: int,
    current_user: User = Depends(require_role(UserRole.INSTRUCTOR)),
    db: Session = Depends(get_db),
):
    return service.cancel_borrow_request(db, request_id, current_user)


@router.get("/requests", response_model=list[BorrowRequestResponse])
def list_borrow_requests(
    status_filter: BorrowRequestStatus | None = None,
    _: User = Depends(
        require_role(UserRole.TRIL_ADMIN, UserRole.DEPT_HEAD, UserRole.CUSTODIAN)
    ),
    db: Session = Depends(get_db),
):
    return service.list_borrow_requests(db, status_filter)


@router.get("/history", response_model=list[BorrowHistoryResponse])
def list_borrow_history(
    _: User = Depends(
        require_role(UserRole.TRIL_ADMIN, UserRole.DEPT_HEAD, UserRole.CUSTODIAN)
    ),
    db: Session = Depends(get_db),
):
    return service.list_borrow_history(db)


@router.post("/requests/{request_id}/review", response_model=BorrowRequestResponse)
def review_borrow_request(
    request_id: int,
    payload: BorrowRequestReview,
    current_user: User = Depends(require_role(UserRole.TRIL_ADMIN, UserRole.CUSTODIAN)),
    db: Session = Depends(get_db),
):
    return service.review_borrow_request(db, request_id, payload, current_user)


@router.post("", response_model=BorrowResponse, status_code=201)
def checkout_asset(
    payload: BorrowCreate,
    current_user: User = Depends(require_role(UserRole.TRIL_ADMIN, UserRole.CUSTODIAN)),
    db: Session = Depends(get_db),
):
    return service.checkout_asset(db, payload, current_user)


@router.post("/{borrow_id}/return", response_model=BorrowResponse)
def return_asset(
    borrow_id: int,
    payload: BorrowReturn = BorrowReturn(),
    current_user: User = Depends(require_role(UserRole.TRIL_ADMIN, UserRole.CUSTODIAN)),
    db: Session = Depends(get_db),
):
    return service.return_asset(db, borrow_id, payload.notes, current_user)