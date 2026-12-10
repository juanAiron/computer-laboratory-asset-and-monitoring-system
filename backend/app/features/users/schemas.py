from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, model_validator
from app.core.config import settings
from app.features.users.models import UserRole

GOOGLE_ONLY_ROLES = {UserRole.STUDENT, UserRole.INSTRUCTOR}


class UserCreate(BaseModel):
    id_number: str | None = None
    email: EmailStr
    full_name: str
    course_year: str | None = None
    role: UserRole = UserRole.STUDENT
    password: str | None = None

    @model_validator(mode="after")
    def validate_role_and_course_rules(self):
        self.email = self.email.lower().strip()
        if self.course_year is not None:
            self.course_year = self.course_year.strip() or None
        if self.role == UserRole.STUDENT and not self.course_year:
            raise ValueError("Course and year are required for student accounts.")
        if self.role in GOOGLE_ONLY_ROLES:
            if not self.email.endswith(f"@{settings.ALLOWED_EMAIL_DOMAIN}"):
                raise ValueError(f"{self.role.value} accounts must end with @{settings.ALLOWED_EMAIL_DOMAIN}")
        else:
            # Custodians, Dept Heads, and TRIL Admins without SLU Google accounts need a local password
            if not self.email.endswith(f"@{settings.ALLOWED_EMAIL_DOMAIN}") and not self.password:
                raise ValueError("A password is required for non-SLU Google staff accounts")
        return self


class UserUpdate(BaseModel):
    id_number: str | None = None
    full_name: str | None = None
    course_year: str | None = None
    role: UserRole | None = None
    password: str | None = None
    is_active: bool | None = None


class ProfileUpdate(BaseModel):
    full_name: str
    course_year: str | None = None
    department: str | None = None
    office: str | None = None
    profile_visibility: str | None = None
    activity_visibility: str | None = None


class PasswordChange(BaseModel):
    current_password: str
    new_password: str
    confirm_password: str


class UserResponse(BaseModel):
    id: int
    id_number: str | None
    email: str
    full_name: str
    course_year: str | None
    profile_photo_url: str | None
    department: str | None
    office: str | None
    profile_visibility: str
    activity_visibility: str
    role: UserRole
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class UserAdminResponse(UserResponse):
    has_local_password: bool
    last_login_at: datetime | None = None


class AdminPasswordResetResponse(BaseModel):
    temporary_password: str


class UserInactivityReviewResponse(BaseModel):
    id: int
    user_id: int
    inactive_since: datetime
    last_login_at: datetime | None
    detected_at: datetime
    account_name_snapshot: str
    account_email_snapshot: str
    status: str
    decision: str | None
    reviewed_at: datetime | None
    reviewed_by_id: int | None

    model_config = {"from_attributes": True}


class UserInactivityReviewResolve(BaseModel):
    decision: Literal["reactivate", "anonymize"]


class UserActionLogResponse(BaseModel):
    id: int
    action: str
    entity_type: str
    entity_id: int | None
    details: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class InstructorSummary(BaseModel):
    id: int
    full_name: str
    profile_photo_url: str | None = None
    department: str | None = None
    office: str | None = None

    model_config = {"from_attributes": True}


class InstructorOptionResponse(InstructorSummary):
    email: str


class CSVImportResult(BaseModel):
    created: int
    updated: int
    skipped: int
    errors: list[str]