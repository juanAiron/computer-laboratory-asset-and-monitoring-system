from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session

from app.core.permissions import require_role
from app.core.permissions import get_current_user, get_current_user_for_password_change
from app.db.session import get_db
from app.features.auth import service as auth_service
from app.features.auth.cookies import set_refresh_cookie
from app.features.auth.schemas import TokenResponse, UserSummary
from app.features.users import service
from app.features.users.models import User, UserRole
from app.features.users.schemas import (
    AdminPasswordResetResponse,
    CSVImportResult,
    InstructorOptionResponse,
    PasswordChange,
    ProfileUpdate,
    UserCreate,
    UserActionLogResponse,
    UserInactivityReviewResolve,
    UserInactivityReviewResponse,
    UserAdminResponse,
    UserResponse,
    UserUpdate,
)

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=UserResponse)
def get_profile(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserResponse)
def update_profile(
    payload: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.update_profile(db, current_user, payload)


@router.post("/me/password", response_model=TokenResponse)
def change_password(
    payload: PasswordChange,
    response: Response,
    current_user: User = Depends(get_current_user_for_password_change),
    db: Session = Depends(get_db),
):
    updated_user = service.change_password(db, current_user, payload)
    access_token, refresh_token = auth_service._issue_tokens_for_user(updated_user)
    set_refresh_cookie(response, refresh_token)
    return TokenResponse(
        access_token=access_token,
        user=UserSummary.model_validate(updated_user),
    )


@router.post("/me/photo", response_model=UserResponse)
async def upload_profile_photo(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await service.upload_profile_photo(db, current_user, file)


@router.get("", response_model=list[UserAdminResponse])
def list_users(
    search: str | None = None,
    role: UserRole | None = None,
    _: User = Depends(require_role(UserRole.TRIL_ADMIN, UserRole.DEPT_HEAD, UserRole.CUSTODIAN)),
    db: Session = Depends(get_db),
):
    return service.list_users(db, search=search, role=role)


@router.post("/{user_id}/reset-password", response_model=AdminPasswordResetResponse)
def reset_user_password(
    user_id: int,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    temporary_password = service.reset_user_password(db, user_id, current_user)
    return AdminPasswordResetResponse(temporary_password=temporary_password)


@router.delete("/{user_id}", status_code=204)
def delete_user_account(
    user_id: int,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    service.delete_user_account(db, user_id, current_user)


@router.get(
    "/inactivity-reviews",
    response_model=list[UserInactivityReviewResponse],
)
def list_inactivity_reviews(
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    return service.list_inactivity_reviews(db)


@router.get(
    "/inactivity-reviews/{review_id}/activity",
    response_model=list[UserActionLogResponse],
)
def list_inactivity_review_activity(
    review_id: int,
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    return service.list_inactivity_review_activity(db, review_id)


@router.post(
    "/inactivity-reviews/{review_id}/resolve",
    response_model=UserInactivityReviewResponse,
)
def resolve_inactivity_review(
    review_id: int,
    payload: UserInactivityReviewResolve,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db),
):
    return service.resolve_inactivity_review(db, review_id, current_user, payload.decision)


@router.get("/instructors", response_model=list[InstructorOptionResponse])
def list_active_instructors(
    _: User = Depends(require_role(UserRole.DEPT_HEAD)),
    db: Session = Depends(get_db),
):
    return service.list_active_instructors(db)


@router.get("/instructors/{instructor_id}", response_model=InstructorOptionResponse)
def get_instructor_profile(
    instructor_id: int,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return service.get_instructor_profile(db, instructor_id)


@router.post("", response_model=UserResponse, status_code=201)
def create_user(
    payload: UserCreate,
    current_user: User = Depends(require_role(UserRole.TRIL_ADMIN, UserRole.DEPT_HEAD)),
    db: Session = Depends(get_db),
):
    if payload.role in (UserRole.SUPER_ADMIN, UserRole.ADMINISTRATOR) and current_user.role != UserRole.SUPER_ADMIN:
        raise HTTPException(
            status_code=403,
            detail="Only Super Administrators can create administrator accounts.",
        )
    return service.create_user(db, payload, current_user)


@router.patch("/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    payload: UserUpdate,
    current_user: User = Depends(require_role(UserRole.TRIL_ADMIN, UserRole.DEPT_HEAD)),
    db: Session = Depends(get_db),
):
    if payload.role is not None and current_user.role == UserRole.ADMINISTRATOR:
        raise HTTPException(status_code=403, detail="Administrators cannot change user roles.")
    if payload.role in (UserRole.SUPER_ADMIN, UserRole.ADMINISTRATOR) and current_user.role != UserRole.SUPER_ADMIN:
        raise HTTPException(status_code=403, detail="Only Super Administrators can assign administrator roles.")
    return service.update_user(db, user_id, payload, current_user)


@router.post("/import-csv", response_model=CSVImportResult)
async def import_csv(
    file: UploadFile = File(...),
    current_user: User = Depends(require_role(UserRole.TRIL_ADMIN)),
    db: Session = Depends(get_db),
):
    content = await file.read()
    return service.import_users_csv(db, content, current_user)