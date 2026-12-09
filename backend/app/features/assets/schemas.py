from datetime import date, datetime
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, Field, field_validator

from app.features.assets.models import (
    AssetCondition,
    AssetEditRequestStatus,
    AssetStatus,
)

MAC_ADDRESS_PATTERN = (
    r"^(?:[0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5}"
    r"|[0-9A-Fa-f]{2}(?:-[0-9A-Fa-f]{2}){5}"
    r"|[0-9A-Fa-f]{12})$"
)


def normalize_optional_mac_address(value: object) -> object:
    if isinstance(value, str):
        return value.strip() or None
    return value


class CategoryCreate(BaseModel):
    name: str
    description: str | None = None


class CategoryResponse(BaseModel):
    id: int
    name: str
    description: str | None

    model_config = {"from_attributes": True}


class AssetCreate(BaseModel):
    asset_tag: str | None = Field(default=None, max_length=60)
    serial_number: str
    name: str
    brand_model: str | None = None
    motherboard: str | None = Field(default=None, max_length=150)
    video_card: str | None = Field(default=None, max_length=150)
    specs: str | None = None
    mac_address: str | None = Field(
        default=None,
        max_length=50,
        pattern=MAC_ADDRESS_PATTERN,
    )
    operating_system: str | None = Field(default=None, max_length=150)
    processor: str | None = Field(default=None, max_length=150)
    ram: str | None = Field(default=None, max_length=50)
    storage: str | None = Field(default=None, max_length=100)
    acquisition_date: date
    acquisition_cost: Decimal | None = Field(default=None, ge=0)
    last_audited_at: datetime | None = None
    assigned_department: str | None = Field(default=None, max_length=150)
    comments: str | None = None
    category_id: int | None = None
    lab_room_id: int | None = None
    station_id: int | None = None
    status: AssetStatus = AssetStatus.AVAILABLE
    condition: AssetCondition = AssetCondition.WORKING

    @field_validator("mac_address", mode="before")
    @classmethod
    def normalize_mac_address(cls, value):
        return normalize_optional_mac_address(value)


class AssetUpdate(BaseModel):
    asset_tag: str | None = Field(default=None, min_length=1, max_length=60)
    serial_number: str | None = None
    name: str | None = None
    brand_model: str | None = None
    motherboard: str | None = Field(default=None, max_length=150)
    video_card: str | None = Field(default=None, max_length=150)
    specs: str | None = None
    mac_address: str | None = Field(
        default=None,
        max_length=50,
        pattern=MAC_ADDRESS_PATTERN,
    )
    operating_system: str | None = Field(default=None, max_length=150)
    processor: str | None = Field(default=None, max_length=150)
    ram: str | None = Field(default=None, max_length=50)
    storage: str | None = Field(default=None, max_length=100)
    acquisition_date: date | None = None
    acquisition_cost: Decimal | None = Field(default=None, ge=0)
    last_audited_at: datetime | None = None
    assigned_department: str | None = Field(default=None, max_length=150)
    comments: str | None = None
    category_id: int | None = None
    lab_room_id: int | None = None
    station_id: int | None = None
    status: AssetStatus | None = None
    condition: AssetCondition | None = None

    @field_validator("mac_address", mode="before")
    @classmethod
    def normalize_mac_address(cls, value):
        return normalize_optional_mac_address(value)


class AssetResponse(BaseModel):
    id: int
    asset_tag: str | None
    serial_number: str | None
    name: str
    brand_model: str | None
    motherboard: str | None
    video_card: str | None
    specs: str | None
    mac_address: str | None
    operating_system: str | None
    processor: str | None
    ram: str | None
    storage: str | None
    acquisition_date: date | None
    acquisition_cost: Decimal | None
    assigned_department: str | None
    last_audited_at: datetime | None
    comments: str | None
    image_url: str | None
    category_id: int | None
    lab_room_id: int | None
    station_id: int | None
    status: AssetStatus
    condition: AssetCondition
    created_at: datetime

    model_config = {"from_attributes": True}


class AssetEditRequestCreate(BaseModel):
    changes: AssetUpdate
    reason: str


class AssetEditRequestReview(BaseModel):
    note: str | None = None


class AssetEditRequestResponse(BaseModel):
    id: int
    asset_id: int
    asset_tag: str | None
    asset_name: str
    requested_by_id: int
    requested_by_name: str
    proposed_changes: dict[str, Any]
    reason: str
    status: AssetEditRequestStatus
    review_note: str | None
    created_at: datetime
    reviewed_at: datetime | None

    model_config = {"from_attributes": True}