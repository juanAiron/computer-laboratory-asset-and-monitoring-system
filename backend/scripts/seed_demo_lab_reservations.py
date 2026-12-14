import argparse
import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

# Ensure backend/ is on sys.path when run as `python scripts/seed_demo_lab_reservations.py`
sys.path.append(str(Path(__file__).resolve().parents[1]))

from sqlalchemy import delete, select

from app.db.session import SessionLocal
from app.features.labs.models import LabReservation, LabReservationStatus, LabRoom
from app.features.users.models import User, UserRole

DEMO_PURPOSE_PREFIX = "Demo table preview reservation "
DEMO_RESERVATION_COUNT = 20
RESERVATION_TIMEZONE = ZoneInfo("Asia/Manila")

COURSES = ("BSIT 1", "BSIT 2", "BSIT 3", "BSIT 4", "BSCpE 2")
ACTIVITIES = ("IT Project-related", "Research-related", "Other")
DEPARTMENTS = ("IT/CS", "CIS", "MMA", "ISTSD")
EQUIPMENT = ("Laptop", "Laptop and HDMI adapter", "None", "USB drive")


def seed_demo_lab_reservations(remove=False):
    db = SessionLocal()
    try:
        demo_filter = LabReservation.purpose.like(f"{DEMO_PURPOSE_PREFIX}%")
        if remove:
            result = db.execute(delete(LabReservation).where(demo_filter))
            db.commit()
            print(f"Removed {result.rowcount or 0} demo lab reservations.")
            return

        lab = db.scalar(
            select(LabRoom)
            .where(LabRoom.is_active.is_(True))
            .order_by(LabRoom.code)
        )
        requester = db.scalar(
            select(User)
            .where(User.role == UserRole.INSTRUCTOR, User.is_active.is_(True))
            .order_by(User.id)
        )
        if lab is None:
            raise RuntimeError("No active lab room exists. Create a lab before seeding demo reservations.")
        if requester is None:
            raise RuntimeError("No active instructor account exists for the demo reservations.")

        existing_purposes = set(db.scalars(
            select(LabReservation.purpose).where(demo_filter)
        ).all())
        now = datetime.now(RESERVATION_TIMEZONE).replace(second=0, microsecond=0)
        reservations = []
        for index in range(1, DEMO_RESERVATION_COUNT + 1):
            purpose = (
                f"{DEMO_PURPOSE_PREFIX}{index:02d} of {DEMO_RESERVATION_COUNT}: "
                "review table and expandable details"
            )
            if purpose in existing_purposes:
                continue

            start_at = (now + timedelta(days=index)).replace(
                hour=8 + ((index - 1) % 8),
                minute=0,
            )
            reservations.append(
                LabReservation(
                    lab_room_id=lab.id,
                    instructor_id=requester.id,
                    start_at=start_at,
                    end_at=start_at + timedelta(hours=2),
                    course_name=COURSES[(index - 1) % len(COURSES)],
                    purpose=purpose,
                    activity_type=ACTIVITIES[(index - 1) % len(ACTIVITIES)],
                    department=DEPARTMENTS[(index - 1) % len(DEPARTMENTS)],
                    endorser_name="Demo Faculty Endorser",
                    equipment_brought=EQUIPMENT[(index - 1) % len(EQUIPMENT)],
                    remarks=f"Demo record {index:02d} for reservation table preview.",
                    participants=[],
                    attendee_count=8 + index,
                    status=LabReservationStatus.PENDING,
                )
            )

        db.add_all(reservations)
        db.commit()
        print(
            f"Created {len(reservations)} demo lab reservations; "
            f"{len(existing_purposes)} already existed."
        )
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Seed or remove clearly marked demo reservations for the lab queue UI."
    )
    parser.add_argument(
        "--remove",
        action="store_true",
        help="Delete only reservations created by this demo seeder.",
    )
    seed_demo_lab_reservations(remove=parser.parse_args().remove)
