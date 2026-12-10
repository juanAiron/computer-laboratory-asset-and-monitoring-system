from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.db.session import get_db
from app.features.notifications import service
from app.features.notifications.schemas import (
    ActivityNotificationResponse,
    NotificationCategory,
    NotificationOverviewResponse,
)
from app.features.users.models import User

router = APIRouter(prefix="/notifications", tags=["Notifications"])
CurrentUser = Annotated[User, Depends(get_current_user)]
DatabaseSession = Annotated[Session, Depends(get_db)]


@router.get("/overview", response_model=NotificationOverviewResponse)
def get_overview(
    current_user: CurrentUser,
    db: DatabaseSession,
):
    return service.get_notification_overview(db, current_user)


@router.get("/activity/{category}", response_model=list[ActivityNotificationResponse])
def get_activity(
    category: NotificationCategory,
    current_user: CurrentUser,
    db: DatabaseSession,
):
    return service.list_activity(db, current_user, category)


@router.post("/activity/{category}/read", status_code=204)
def mark_activity_as_read(
    category: NotificationCategory,
    current_user: CurrentUser,
    db: DatabaseSession,
):
    service.mark_activity_read(db, current_user, category)


@router.post("/activity/{category}/{activity_id}/read", status_code=204)
def mark_activity_item_as_read(
    category: NotificationCategory,
    activity_id: int,
    current_user: CurrentUser,
    db: DatabaseSession,
):
    if not service.mark_activity_read(db, current_user, category, activity_id):
        raise HTTPException(status_code=404, detail="Activity notification not found")
