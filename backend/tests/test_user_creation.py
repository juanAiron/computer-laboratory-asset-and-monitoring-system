from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from app.features.users.models import UserRole
from app.features.users.schemas import UserCreate
from app.features.users.service import create_user
from app.shared.audit import AuditLog


@pytest.mark.parametrize("course_year", [None, "", "   "])
def test_student_creation_requires_course_and_year(course_year):
    with pytest.raises(ValidationError, match="Course and year are required"):
        UserCreate(
            email="student@slu.edu.ph",
            full_name="Student",
            role=UserRole.STUDENT,
            course_year=course_year,
        )


def test_course_and_year_is_trimmed_and_remains_optional_for_staff():
    student = UserCreate(
        email="student@slu.edu.ph",
        full_name="Student",
        role=UserRole.STUDENT,
        course_year=" BSIT 2 ",
    )
    staff = UserCreate(
        email="staff@slu.edu.ph",
        full_name="Staff",
        role=UserRole.CUSTODIAN,
    )

    assert student.course_year == "BSIT 2"
    assert staff.course_year is None


def test_administrator_creation_audit_uses_display_label():
    class FakeSession:
        def __init__(self):
            self.added = []

        def scalar(self, _statement):
            return None

        def add(self, instance):
            self.added.append(instance)

        def flush(self):
            pass

        def commit(self):
            pass

        def refresh(self, _instance):
            pass

    session = FakeSession()
    user = create_user(
        session,
        UserCreate(
            email="admin@slu.edu.ph",
            full_name="Administrator",
            role=UserRole.SUPER_ADMIN,
            password="secure-password",
        ),
        actor=SimpleNamespace(id=1, role=UserRole.SUPER_ADMIN),
    )

    audit = next(instance for instance in session.added if isinstance(instance, AuditLog))
    assert user.role == UserRole.SUPER_ADMIN
    assert audit.details == "Registered admin@slu.edu.ph as Super Administrator"
