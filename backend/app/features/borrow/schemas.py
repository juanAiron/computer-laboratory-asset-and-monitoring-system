from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.features.borrow.models import BorrowRequestStatus


class BorrowCreate(BaseModel):
    asset_id: int
    borrower_id: int
    due_at: datetime
    notes: str | None = None


class BorrowReturn(BaseModel):
    notes: str | None = None


class BorrowResponse(BaseModel):
    id: int
    asset_id: int
    asset_tag: str | None
    asset_name: str
    borrower_id: int
    borrower_name: str
    issued_by_id: int
    borrowed_at: datetime
    due_at: datetime
    returned_at: datetime | None
    is_overdue: bool
    notes: str | None


class BorrowAvailableAssetResponse(BaseModel):
    id: int
    asset_tag: str | None
    name: str
    category_name: str | None
    image_url: str | None


class BorrowRequestCreate(BaseModel):
    asset_id: int
    requested_due_at: datetime
    reason: str = Field(min_length=5, max_length=2000)
    reservation_id: int | None = None


class BorrowRequestReview(BaseModel):
    decision: Literal["approve", "deny"]
    note: str | None = Field(default=None, max_length=2000)


class BorrowRequestResponse(BaseModel):
    id: int
    asset_id: int
    asset_tag: str | None
    asset_name: str
    requester_id: int
    requester_name: str
    reservation_id: int | None
    requested_due_at: datetime
    reason: str
    status: BorrowRequestStatus
    reviewed_by_id: int | None
    review_note: str | None
    reviewed_at: datetime | None
    borrow_id: int | None
    created_at: datetime


class BorrowHistoryResponse(BaseModel):
    id: int
    action: str
    actor_name: str | None
    actor_role: str | None
    entity_type: str
    entity_id: int | None
    details: str | None
    created_at: datetime