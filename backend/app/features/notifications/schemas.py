from datetime import datetime
from typing import Literal

from pydantic import BaseModel

NotificationCategory = Literal[
    "accounts",
    "reservations",
    "equipment",
    "assets",
    "schedules",
    "other_activity",
]


class NotificationCategorySummary(BaseModel):
    category: NotificationCategory
    label: str
    unread_count: int


class NotificationOverviewResponse(BaseModel):
    inactive_account_count: int
    unread_activity_count: int
    categories: list[NotificationCategorySummary]


class ActivityNotificationResponse(BaseModel):
    id: int
    category: NotificationCategory
    action: str
    is_read: bool
    actor_name: str | None
    actor_role: str | None
    entity_type: str
    entity_id: int | None
    details: str | None
    created_at: datetime
