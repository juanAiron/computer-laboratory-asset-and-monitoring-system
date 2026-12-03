"""Standardize hardware inventory categories."""
from collections.abc import Sequence
from datetime import UTC, datetime

import sqlalchemy as sa

from alembic import op

revision: str = "fd4e5f6a7b89"
down_revision: str | None = "fc3d4e5f6a78"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


CATEGORY_DEFINITIONS = (
    ("Computers", "Desktop computers, system units, and laptops"),
    ("Monitors & Displays", "Monitors, screens, and display equipment"),
    ("Peripherals", "Keyboards, mice, webcams, and docking stations"),
    ("Networking", "Routers, switches, access points, and networking equipment"),
    ("Audio/Visual", "Speakers, headsets, projectors, and microphones"),
    ("Components & Parts", "RAM, SSDs, power supplies, and replacement parts"),
    ("Cables & Adapters", "HDMI, Ethernet, power cords, and adapters"),
)

LEGACY_CATEGORY_TARGETS = {
    "Desktop Computer": "Computers",
    "System Unit": "Computers",
    "Laptop": "Computers",
    "Monitor": "Monitors & Displays",
    "Keyboard": "Peripherals",
    "Mouse": "Peripherals",
    "Networking Equipment": "Networking",
}


def upgrade() -> None:
    bind = op.get_bind()
    categories = sa.table(
        "categories",
        sa.column("id", sa.Integer()),
        sa.column("name", sa.String(length=100)),
        sa.column("description", sa.Text()),
        sa.column("created_at", sa.DateTime(timezone=True)),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    assets = sa.table("assets", sa.column("category_id", sa.Integer()))
    now = datetime.now(UTC)
    category_ids = {}

    for name, description in CATEGORY_DEFINITIONS:
        category_id = bind.execute(
            sa.select(categories.c.id).where(categories.c.name == name)
        ).scalar_one_or_none()
        if category_id is None:
            bind.execute(
                categories.insert().values(
                    name=name,
                    description=description,
                    created_at=now,
                    updated_at=now,
                )
            )
            category_id = bind.execute(
                sa.select(categories.c.id).where(categories.c.name == name)
            ).scalar_one()
        else:
            bind.execute(
                categories.update()
                .where(categories.c.id == category_id)
                .values(description=description, updated_at=now)
            )
        category_ids[name] = category_id

    for legacy_name, target_name in LEGACY_CATEGORY_TARGETS.items():
        target_id = category_ids[target_name]
        legacy_ids = bind.execute(
            sa.select(categories.c.id).where(categories.c.name == legacy_name)
        ).scalars().all()
        for legacy_id in legacy_ids:
            if legacy_id == target_id:
                continue
            bind.execute(
                assets.update()
                .where(assets.c.category_id == legacy_id)
                .values(category_id=target_id)
            )
            bind.execute(categories.delete().where(categories.c.id == legacy_id))


def downgrade() -> None:
    # Consolidated assignments cannot be safely split back into the old categories.
    pass
