import csv
import io
import re
from datetime import datetime, timezone
from pathlib import Path
import shutil
import uuid
from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from fastapi import UploadFile
from app.core.security import generate_temporary_password, hash_password, verify_password

from app.core.config import settings
from app.features.users.models import User, UserInactivityReview, UserRole
from app.features.users.schemas import CSVImportResult, PasswordChange, ProfileUpdate, UserCreate, UserUpdate
from app.shared.audit import AuditLog


def list_users(db: Session, search: str | None = None, role: UserRole | None = None) -> list[User]:
    stmt = select(User).where(User.is_archived.is_(False)).order_by(User.full_name.asc())
    if role:
        stmt = stmt.where(User.role == role)
    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                User.full_name.ilike(pattern),
                User.email.ilike(pattern),
                User.id_number.ilike(pattern),
                User.course_year.ilike(pattern),
            )
        )
    return list(db.scalars(stmt).all())


def list_active_instructors(db: Session) -> list[User]:
    stmt = (
        select(User)
        .where(
            User.role == UserRole.INSTRUCTOR,
            User.is_active.is_(True),
            User.deactivated_at.is_(None),
        )
        .order_by(User.full_name.asc())
    )
    return list(db.scalars(stmt).all())


def get_instructor_profile(db: Session, instructor_id: int) -> User:
    instructor = db.get(User, instructor_id)
    if (
        not instructor
        or instructor.role != UserRole.INSTRUCTOR
        or not instructor.is_active
        or instructor.deactivated_at is not None
        or instructor.profile_visibility == "private"
    ):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Instructor profile not found")
    return instructor


def create_user(db: Session, payload: UserCreate, actor: User) -> User:
    if payload.role in (UserRole.SUPER_ADMIN, UserRole.ADMINISTRATOR) and actor.role != UserRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Super Administrators can create administrator accounts.",
        )

    if db.scalar(select(User).where(User.email == payload.email)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    if payload.id_number and db.scalar(select(User).where(User.id_number == payload.id_number)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="ID number already registered")

    user = User(
        id_number=payload.id_number,
        email=payload.email,
        full_name=payload.full_name.strip(),
        course_year=payload.course_year.strip() if payload.course_year else None,
        role=payload.role,
        password_hash=hash_password(payload.password) if payload.password else None,
        is_active=True,
    )
    db.add(user)
    db.flush()

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="USER_CREATED",
            entity_type="user",
            entity_id=user.id,
            details=f"Registered {user.email} as {user.role.display_name}",
        )
    )
    db.commit()
    db.refresh(user)
    return user


def update_user(db: Session, user_id: int, payload: UserUpdate, actor: User) -> User:
    user = db.get(User, user_id)
    if not user or user.is_archived:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if payload.role is not None:
        if actor.role == UserRole.ADMINISTRATOR:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Administrators cannot change user roles.",
            )
        if user.id == actor.id and payload.role != actor.role:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="You cannot change your own role.",
            )
        if user.role == UserRole.SUPER_ADMIN and actor.role != UserRole.SUPER_ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Super Administrators can change a Super Administrator role.",
            )
        if payload.role in (UserRole.SUPER_ADMIN, UserRole.ADMINISTRATOR) and actor.role != UserRole.SUPER_ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Super Administrators can assign administrator roles.",
            )

    if payload.id_number is not None:
        user.id_number = payload.id_number
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.course_year is not None:
        user.course_year = payload.course_year.strip() or None
    if payload.role is not None and payload.role != user.role:
        user.role = payload.role
        user.token_version += 1
    if payload.is_active is not None and payload.is_active != user.is_active:
        user.is_active = payload.is_active
        changed_at = datetime.now(timezone.utc)
        user.deactivated_at = None if payload.is_active else changed_at
        user.token_version += 1
        if payload.is_active:
            user.last_login_at = changed_at
            pending_reviews = db.scalars(
                select(UserInactivityReview).where(
                    UserInactivityReview.user_id == user.id,
                    UserInactivityReview.status == "pending",
                )
            ).all()
            for review in pending_reviews:
                review.status = "reactivated"
                review.decision = "reactivate"
                review.reviewed_at = changed_at
                review.reviewed_by_id = actor.id

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="USER_UPDATED",
            entity_type="user",
            entity_id=user.id,
            details=f"Updated user {user.email}",
        )
    )
    db.commit()
    db.refresh(user)
    return user


def reset_user_password(db: Session, user_id: int, actor: User) -> str:
    if user_id == actor.id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Use the account password-change flow to update your own password.",
        )

    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if not user or user.is_archived:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if not user.password_hash and user.role != UserRole.STUDENT:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This account does not use a local password.",
        )

    temporary_password = generate_temporary_password()
    user.password_hash = hash_password(temporary_password)
    user.must_change_password = True
    user.token_version += 1
    db.add(
        AuditLog(
            actor_id=actor.id,
            action="USER_PASSWORD_RESET_BY_ADMIN",
            entity_type="user",
            entity_id=user.id,
            details=f"{actor.role.display_name} reset the local password; a change is required at next sign-in.",
        )
    )
    db.commit()
    return temporary_password


def _anonymize_user(user: User, anonymized_at: datetime) -> None:
    user.email = f"deleted-user-{user.id}@deleted.invalid"
    user.id_number = None
    user.full_name = f"Deleted user #{user.id}"
    user.course_year = None
    user.profile_photo_url = None
    user.department = None
    user.office = None
    user.password_hash = None
    user.must_change_password = False
    user.is_active = False
    user.is_archived = True
    user.deactivated_at = anonymized_at
    user.token_version += 1


def delete_user_account(db: Session, user_id: int, actor: User) -> None:
    if actor.role == UserRole.ADMINISTRATOR:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrators cannot delete user accounts.",
        )

    if user_id == actor.id:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You cannot delete your own account.",
        )

    user = db.scalar(select(User).where(User.id == user_id).with_for_update())
    if not user or user.is_archived:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if user.role == UserRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Super Administrator accounts cannot be deleted here.",
        )

    deleted_at = datetime.now(timezone.utc)
    _anonymize_user(user, deleted_at)

    pending_reviews = db.scalars(
        select(UserInactivityReview).where(
            UserInactivityReview.user_id == user.id,
            UserInactivityReview.status == "pending",
        )
    ).all()
    for review in pending_reviews:
        review.status = "anonymized"
        review.decision = "anonymize"
        review.reviewed_at = deleted_at
        review.reviewed_by_id = actor.id

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="USER_ACCOUNT_ANONYMIZED",
            entity_type="user",
            entity_id=user.id,
            details=f"{actor.role.display_name} anonymized the account; linked records and audit history were retained.",
        )
    )
    db.commit()


def record_successful_login(db: Session, user: User) -> None:
    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)


def process_inactive_accounts(
    db: Session,
    now: datetime | None = None,
) -> int:
    detected_at = now or datetime.now(timezone.utc)
    try:
        cutoff = detected_at.replace(year=detected_at.year - 4)
    except ValueError:
        cutoff = detected_at.replace(year=detected_at.year - 4, day=28)

    users = db.scalars(
        select(User)
        .where(
            User.is_active.is_(True),
            User.is_archived.is_(False),
            func.coalesce(User.last_login_at, User.created_at) <= cutoff,
        )
        .with_for_update()
    ).all()
    deactivated_count = 0

    for user in users:
        inactive_since = user.last_login_at or user.created_at
        existing_review = db.scalar(
            select(UserInactivityReview.id).where(
                UserInactivityReview.user_id == user.id,
                UserInactivityReview.inactive_since == inactive_since,
            )
        )
        if existing_review:
            continue

        user.is_active = False
        user.deactivated_at = detected_at
        user.token_version += 1
        db.add(
            UserInactivityReview(
                user_id=user.id,
                inactive_since=inactive_since,
                last_login_at=user.last_login_at,
                detected_at=detected_at,
                account_name_snapshot=user.full_name,
                account_email_snapshot=user.email,
                status="pending",
            )
        )
        db.add(
            AuditLog(
                actor_id=None,
                action="USER_AUTO_DEACTIVATED",
                entity_type="user",
                entity_id=user.id,
                details="Account deactivated after four years without a successful login.",
            )
        )
        deactivated_count += 1

    if deactivated_count:
        db.commit()
    else:
        db.rollback()
    return deactivated_count


def list_inactivity_reviews(db: Session) -> list[UserInactivityReview]:
    return list(
        db.scalars(
            select(UserInactivityReview)
            .where(UserInactivityReview.status == "pending")
            .order_by(UserInactivityReview.detected_at.desc(), UserInactivityReview.id.desc())
        ).all()
    )


def resolve_inactivity_review(
    db: Session,
    review_id: int,
    actor: User,
    decision: str,
) -> UserInactivityReview:
    review = db.get(UserInactivityReview, review_id)
    if not review:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inactivity review not found")
    if review.status != "pending":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This inactivity review has already been resolved")

    user = db.get(User, review.user_id)
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reviewed user account not found")

    reviewed_at = datetime.now(timezone.utc)
    review.reviewed_at = reviewed_at
    review.reviewed_by_id = actor.id
    review.decision = decision
    review.status = "anonymized" if decision == "anonymize" else "reactivated"

    if decision == "reactivate":
        user.is_active = True
        user.deactivated_at = None
        user.last_login_at = reviewed_at
        user.token_version += 1
        audit_action = "USER_REACTIVATED_AFTER_INACTIVITY"
        audit_details = f"{actor.role.display_name} reactivated the account and reset its inactivity period."
    else:
        _anonymize_user(user, reviewed_at)
        audit_action = "USER_ANONYMIZED_AFTER_INACTIVITY"
        audit_details = f"{actor.role.display_name} anonymized the account; linked records and audit history were retained."

    db.add(
        AuditLog(
            actor_id=actor.id,
            action=audit_action,
            entity_type="user",
            entity_id=user.id,
            details=audit_details,
        )
    )
    db.commit()
    db.refresh(review)
    return review


def list_inactivity_review_activity(
    db: Session,
    review_id: int,
) -> list[AuditLog]:
    review = db.get(UserInactivityReview, review_id)
    if not review:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inactivity review not found")

    return list(
        db.scalars(
            select(AuditLog)
            .where(
                or_(
                    AuditLog.actor_id == review.user_id,
                    (AuditLog.entity_type == "user") & (AuditLog.entity_id == review.user_id),
                )
            )
            .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        ).all()
    )


def update_profile(db: Session, user: User, payload: ProfileUpdate) -> User:
    full_name = " ".join(payload.full_name.strip().split())
    if len(full_name) < 2:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Display name is too short")
    user.full_name = full_name
    if user.role != UserRole.STUDENT:
        user.course_year = payload.course_year.strip() if payload.course_year else None
        user.department = payload.department.strip() if payload.department else None
        user.office = payload.office.strip() if payload.office else None
    if payload.profile_visibility in {"private", "members", "public"}:
        user.profile_visibility = payload.profile_visibility
    if payload.activity_visibility in {"private", "members"}:
        user.activity_visibility = payload.activity_visibility
    db.commit()
    db.refresh(user)
    return user


def change_password(db: Session, user: User, payload: PasswordChange) -> User:
    if not user.password_hash or not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Passwords do not match")
    password = payload.new_password
    if (
        len(password) < 10
        or not re.search(r"[A-Z]", password)
        or not re.search(r"[a-z]", password)
        or not re.search(r"\d", password)
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must be 10+ characters with uppercase, lowercase, and a number",
        )
    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    user.token_version += 1
    db.commit()
    db.refresh(user)
    return user


async def upload_profile_photo(db: Session, user: User, file: UploadFile) -> User:
    if file.content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only JPG, PNG, and WebP images are allowed")

    upload_dir = Path("uploads/profiles")
    upload_dir.mkdir(parents=True, exist_ok=True)
    extension = Path(file.filename or "").suffix.lower() or ".jpg"
    filename = f"{user.id}-{uuid.uuid4().hex}{extension}"
    destination = upload_dir / filename

    with destination.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    if user.profile_photo_url:
        old_path = Path(user.profile_photo_url.lstrip("/"))
        if old_path.exists():
            old_path.unlink()

    user.profile_photo_url = f"/uploads/profiles/{filename}"
    db.commit()
    db.refresh(user)
    return user


def import_users_csv(db: Session, file_bytes: bytes, actor: User) -> CSVImportResult:
    """
    Parses SLU registrar CSV format:
    No. | ID Number | Name | Course&Year | EMAIL | Status (optional: Role)
    """
    text = file_bytes.decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(text))

    created = 0
    updated = 0
    skipped = 0
    errors: list[str] = []

    for row_num, raw_row in enumerate(reader, start=2):
        row = {k.strip().lower().replace(" ", ""): (v or "").strip() for k, v in raw_row.items() if k}

        id_number = row.get("idnumber") or None
        full_name = row.get("name") or row.get("fullname") or ""
        course_year = row.get("course&year") or row.get("courseyear") or None
        email = (row.get("email") or "").lower()
        enrollment_status = (row.get("status") or "enrolled").lower()
        raw_role = (row.get("role") or "student").lower()

        if not full_name:
            errors.append(f"Row {row_num}: Missing Name")
            continue

        if not email and id_number:
            email = f"{id_number}@{settings.ALLOWED_EMAIL_DOMAIN}"

        if not email:
            errors.append(f"Row {row_num}: Missing both EMAIL and ID Number")
            continue

        if not email.endswith(f"@{settings.ALLOWED_EMAIL_DOMAIN}"):
            errors.append(f"Row {row_num}: {email} is not an @{settings.ALLOWED_EMAIL_DOMAIN} address")
            continue

        try:
            role = UserRole(raw_role)
        except ValueError:
            errors.append(f"Row {row_num}: Invalid role '{raw_role}'")
            continue

        if role in (UserRole.SUPER_ADMIN, UserRole.ADMINISTRATOR) and actor.role != UserRole.SUPER_ADMIN:
            errors.append(f"Row {row_num}: Only Super Administrators can assign administrator roles")
            continue

        is_enrolled = enrollment_status == "enrolled"

        existing_user = db.scalar(select(User).where(User.email == email))
        if existing_user:
            existing_user.full_name = full_name
            if id_number:
                existing_user.id_number = id_number
            if course_year:
                existing_user.course_year = course_year
            existing_user.is_active = is_enrolled
            existing_user.deactivated_at = None if is_enrolled else datetime.now(timezone.utc)
            updated += 1
            continue

        if not is_enrolled:
            skipped += 1
            continue

        db.add(
            User(
                id_number=id_number,
                email=email,
                full_name=full_name,
                course_year=course_year,
                role=role,
                is_active=True,
            )
        )
        created += 1

    db.add(
        AuditLog(
            actor_id=actor.id,
            action="USER_CSV_IMPORT",
            entity_type="user",
            details=f"CSV Import: {created} created, {updated} updated, {skipped} skipped",
        )
    )
    db.commit()
    return CSVImportResult(created=created, updated=updated, skipped=skipped, errors=errors)