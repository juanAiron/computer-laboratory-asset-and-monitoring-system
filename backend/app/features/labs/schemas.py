from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.features.labs.models import LabReservationStatus
from app.features.users.models import UserRole


class LabRoomCreate(BaseModel):
    code: str = Field(min_length=4, max_length=10)
    name: str = Field(min_length=1, max_length=100)
    schedule_button_label: str | None = Field(default=None, max_length=100)
    building: str | None = Field(default=None, max_length=100)
    capacity: int = Field(default=40, gt=0)


class LabRoomResponse(BaseModel):
    id: int
    code: str
    name: str
    schedule_button_label: str | None
    building: str | None
    capacity: int
    is_active: bool

    model_config = {"from_attributes": True}


class LabStationCreate(BaseModel):
    station_number: str
    qr_code: str | None = None
    is_operational: bool = True


class StationOccupancyOut(BaseModel):
    id: int
    station_number: str
    qr_code: str
    is_operational: bool
    status: str  # "available" | "occupied" | "offline"
    occupant_name: str | None = None
    occupant_id_number: str | None = None
    active_log_id: int | None = None


class LabRoomDetailResponse(LabRoomResponse):
    stations: list[StationOccupancyOut]


class LabParticipant(BaseModel):
    id_number: str = Field(pattern=r"^\d{7}$")
    name: str = Field(min_length=1, max_length=150)


class LabReservationCreate(BaseModel):
    lab_room_id: int = Field(gt=0)
    start_at: datetime
    end_at: datetime
    course_name: str = Field(min_length=2, max_length=100)
    purpose: str = Field(min_length=5, max_length=2000)
    activity_type: Literal["IT Project-related", "Research-related", "Other"]
    department: str = Field(min_length=2, max_length=100)
    endorser_name: str = Field(min_length=2, max_length=150)
    equipment_brought: str = Field(default="", max_length=2000)
    remarks: str = Field(default="", max_length=2000)
    participants: list[LabParticipant] = Field(default_factory=list, max_length=12)
    attendee_count: int | None = Field(default=None, gt=0)


class LabReservationReview(BaseModel):
    decision: Literal["approve", "deny"]
    note: str | None = Field(default=None, max_length=2000)


class LabReservationResponse(BaseModel):
    id: int
    lab_room_id: int
    lab_code: str
    lab_name: str
    instructor_id: int
    instructor_name: str
    requester_id: int
    requester_name: str
    requester_role: UserRole
    start_at: datetime
    end_at: datetime
    course_name: str
    purpose: str
    activity_type: str
    department: str
    endorser_name: str
    equipment_brought: str
    remarks: str
    participants: list[LabParticipant]
    attendee_count: int
    status: LabReservationStatus
    reviewed_by_id: int | None
    review_note: str | None
    reviewed_at: datetime | None
    created_at: datetime


class LabReservationHistoryResponse(BaseModel):
    id: int
    action: str
    actor_name: str | None
    actor_role: UserRole | None
    entity_id: int | None
    details: str | None
    created_at: datetime