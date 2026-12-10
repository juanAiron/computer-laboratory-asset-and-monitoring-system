import enum
from datetime import datetime
from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String, UniqueConstraint, false
from sqlalchemy.orm import Mapped, mapped_column

from app.shared.audit import Base, TimestampMixin


class UserRole(str, enum.Enum):
    SUPER_ADMIN = "super_admin"
    ADMINISTRATOR = "administrator"
    TRIL_ADMIN = "tril_admin"
    DEPT_HEAD = "dept_head"
    CUSTODIAN = "custodian"
    INSTRUCTOR = "instructor"
    STUDENT = "student"

    @property
    def display_name(self) -> str:
        return {
            UserRole.SUPER_ADMIN: "Super Administrator",
            UserRole.ADMINISTRATOR: "Administrator",
            UserRole.TRIL_ADMIN: "TRIL Coordinator",
            UserRole.DEPT_HEAD: "Department Head",
            UserRole.CUSTODIAN: "Lab Custodian",
            UserRole.INSTRUCTOR: "Instructor",
            UserRole.STUDENT: "Student",
        }[self]


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    id_number: Mapped[str | None] = mapped_column(String(30), unique=True, index=True, nullable=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    course_year: Mapped[str | None] = mapped_column(String(50), nullable=True)
    profile_photo_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    department: Mapped[str | None] = mapped_column(String(100), nullable=True)
    office: Mapped[str | None] = mapped_column(String(100), nullable=True)
    profile_visibility: Mapped[str] = mapped_column(String(20), default="members", nullable=False)
    activity_visibility: Mapped[str] = mapped_column(String(20), default="members", nullable=False)
    role: Mapped[UserRole] = mapped_column(Enum(UserRole), default=UserRole.STUDENT, nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    must_change_password: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=false(),
        nullable=False,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    token_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    deactivated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    @property
    def has_local_password(self) -> bool:
        return self.password_hash is not None


class UserInactivityReview(Base):
    __tablename__ = "user_inactivity_reviews"
    __table_args__ = (
        UniqueConstraint("user_id", "inactive_since", name="uq_user_inactivity_cycle"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    inactive_since: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    detected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    account_name_snapshot: Mapped[str] = mapped_column(String(150), nullable=False)
    account_email_snapshot: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    decision: Mapped[str | None] = mapped_column(String(30), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)