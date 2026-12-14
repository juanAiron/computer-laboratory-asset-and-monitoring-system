from datetime import datetime

from sqlalchemy import String, and_, case, cast, exists, func, literal, or_, select
from sqlalchemy.orm import Session

from app.features.assets.models import AssetEditRequest
from app.features.borrow.models import Borrow, BorrowRequest
from app.features.labs.models import LabReservation
from app.features.notifications.models import NotificationReadState
from app.features.sessions.models import ClassSchedule
from app.features.software_assets.models import SoftwareEditRequest
from app.features.users.models import User, UserInactivityReview, UserRole
from app.shared.audit import AuditLog

CATEGORY_LABELS = {
    "accounts": "Account activity",
    "reservations": "Lab reservations",
    "equipment": "Equipment activity",
    "assets": "Asset changes",
    "schedules": "Schedule changes",
    "other_activity": "Other system activity",
}


def _activity_category():
    return case(
        (
            AuditLog.entity_type.in_(("borrow", "borrow_request"))
            | AuditLog.action.like("BORROW_%")
            | AuditLog.action.in_(("ASSET_CHECKED_OUT", "ASSET_RETURNED")),
            "equipment",
        ),
        (AuditLog.action.like("LAB_RESERVATION_%"), "reservations"),
        (
            AuditLog.action.like("ASSET_%") | AuditLog.action.like("SOFTWARE_%"),
            "assets",
        ),
        (AuditLog.action.like("CLASS_SCHEDULE_%"), "schedules"),
        (
            AuditLog.action.like("USER_%")
            | AuditLog.action.in_(("BREAK_GLASS_LOGIN", "LOCAL_USER_SIGNUP")),
            "accounts",
        ),
        else_="other_activity",
    )


def _not_actor_activity(user: User):
    return or_(AuditLog.actor_id.is_(None), AuditLog.actor_id != user.id)


def _visible_activity_conditions(user: User):
    base = []
    if user.role in (UserRole.SUPER_ADMIN, UserRole.ADMINISTRATOR):
        return base

    base.append(_not_actor_activity(user))
    if user.role in (UserRole.TRIL_ADMIN, UserRole.DEPT_HEAD):
        return base
    if user.role == UserRole.CUSTODIAN:
        base.append(_activity_category().in_(("assets", "equipment", "other_activity")))
        return base

    related_reservations = select(LabReservation.id).where(
        LabReservation.instructor_id == user.id
    )
    related_borrow_requests = select(BorrowRequest.id).where(
        BorrowRequest.requester_id == user.id
    )
    related_borrows = select(Borrow.id).where(Borrow.borrower_id == user.id)
    related_schedules = select(ClassSchedule.id).where(ClassSchedule.instructor_id == user.id)
    related_assets = select(AssetEditRequest.asset_id).where(
        AssetEditRequest.requested_by_id == user.id
    )
    related_software = select(SoftwareEditRequest.software_asset_id).where(
        SoftwareEditRequest.requested_by_id == user.id
    )
    base.append(
        or_(
            and_(
                AuditLog.entity_type == "lab_reservation",
                AuditLog.entity_id.in_(related_reservations),
            ),
            and_(
                AuditLog.entity_type == "borrow_request",
                AuditLog.entity_id.in_(related_borrow_requests),
            ),
            and_(AuditLog.entity_type == "borrow", AuditLog.entity_id.in_(related_borrows)),
            and_(
                AuditLog.entity_type == "class_schedule",
                AuditLog.entity_id.in_(related_schedules),
            ),
            and_(AuditLog.entity_type == "user", AuditLog.entity_id == user.id),
            and_(AuditLog.entity_type == "asset", AuditLog.entity_id.in_(related_assets)),
            and_(
                AuditLog.entity_type == "software_asset",
                AuditLog.entity_id.in_(related_software),
            ),
        )
    )
    return base


def _read_cursor(db: Session, user_id: int, category: str) -> int | None:
    return db.scalar(
        select(NotificationReadState.last_seen_audit_id).where(
            NotificationReadState.user_id == user_id,
            NotificationReadState.category == category,
        )
    )


def _initialize_read_cursors(db: Session, user: User) -> None:
    existing = set(
        db.scalars(
            select(NotificationReadState.category).where(
                NotificationReadState.user_id == user.id
            )
        ).all()
    )
    missing = [category for category in CATEGORY_LABELS if category not in existing]
    if not missing:
        return

    latest_audit_id = db.scalar(select(func.max(AuditLog.id))) or 0
    db.add_all(
        NotificationReadState(
            user_id=user.id,
            category=category,
            last_seen_audit_id=latest_audit_id,
        )
        for category in missing
    )
    db.commit()


def get_notification_overview(db: Session, user: User) -> dict:
    _initialize_read_cursors(db, user)
    conditions = _visible_activity_conditions(user)
    category_expression = _activity_category()
    categories = []

    for category, label in CATEGORY_LABELS.items():
        last_seen_id = _read_cursor(db, user.id, category) or 0
        unread_count = db.scalar(
            select(func.count(AuditLog.id)).where(
                *conditions,
                category_expression == category,
                AuditLog.id > last_seen_id,
                ~_explicitly_read_activity(user.id),
            )
        ) or 0
        categories.append(
            {
                "category": category,
                "label": label,
                "unread_count": unread_count,
            }
        )

    pending_count = 0
    if user.role in (UserRole.SUPER_ADMIN, UserRole.ADMINISTRATOR):
        pending_count = db.scalar(
            select(func.count(UserInactivityReview.id)).where(
                UserInactivityReview.status == "pending"
            )
        ) or 0

    return {
        "inactive_account_count": pending_count,
        "unread_activity_count": sum(category["unread_count"] for category in categories),
        "categories": categories,
    }


def list_activity(
    db: Session,
    user: User,
    category: str,
    start_at: datetime | None = None,
    end_at: datetime | None = None,
) -> list[dict]:
    if category not in CATEGORY_LABELS:
        return []

    last_seen_id = _read_cursor(db, user.id, category) or 0
    explicitly_read_ids = set(
        db.scalars(
            select(NotificationReadState.last_seen_audit_id).where(
                NotificationReadState.user_id == user.id,
                NotificationReadState.category.like("event:%"),
            )
        ).all()
    )
    conditions = [
        *_visible_activity_conditions(user),
        _activity_category() == category,
    ]
    if start_at is not None:
        conditions.append(AuditLog.created_at >= start_at)
    if end_at is not None:
        conditions.append(AuditLog.created_at <= end_at)

    rows = db.execute(
        select(AuditLog, User.full_name, User.role)
        .outerjoin(User, AuditLog.actor_id == User.id)
        .where(*conditions)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
    ).all()

    return [
        {
            "id": audit.id,
            "category": category,
            "action": audit.action,
            "is_read": audit.id <= last_seen_id or audit.id in explicitly_read_ids,
            "actor_name": actor_name,
            "actor_role": actor_role.value if actor_role else None,
            "entity_type": audit.entity_type,
            "entity_id": audit.entity_id,
            "details": audit.details,
            "created_at": audit.created_at,
        }
        for audit, actor_name, actor_role in rows
    ]


def _explicitly_read_activity(user_id: int):
    return exists(
        select(NotificationReadState.user_id).where(
            NotificationReadState.user_id == user_id,
            NotificationReadState.category
            == (literal("event:") + cast(AuditLog.id, String)),
        )
    )


def mark_activity_read(
    db: Session,
    user: User,
    category: str,
    activity_id: int | None = None,
) -> bool:
    if category not in CATEGORY_LABELS:
        return False

    if activity_id is not None:
        visible_id = db.scalar(
            select(AuditLog.id).where(
                AuditLog.id == activity_id,
                *_visible_activity_conditions(user),
                _activity_category() == category,
            )
        )
        if visible_id is None:
            return False

        marker_category = f"event:{visible_id}"
        if db.get(NotificationReadState, (user.id, marker_category)) is None:
            db.add(
                NotificationReadState(
                    user_id=user.id,
                    category=marker_category,
                    last_seen_audit_id=visible_id,
                )
            )
            db.commit()
        return True

    latest_id = db.scalar(
        select(func.max(AuditLog.id)).where(
            *_visible_activity_conditions(user),
            _activity_category() == category,
        )
    )
    if latest_id is None:
        return True

    state = db.get(NotificationReadState, (user.id, category))
    if state is None:
        db.add(
            NotificationReadState(
                user_id=user.id,
                category=category,
                last_seen_audit_id=latest_id,
            )
        )
    else:
        state.last_seen_audit_id = max(state.last_seen_audit_id, latest_id)
    db.commit()
    return True
