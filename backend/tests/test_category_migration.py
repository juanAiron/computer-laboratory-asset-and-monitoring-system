import importlib.util
from pathlib import Path

from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, text


def test_category_migration_merges_legacy_categories_and_preserves_custom_ones():
    migration_path = (
        Path(__file__).parents[1]
        / "alembic"
        / "versions"
        / "fd4e5f6a7b89_standardize_hardware_categories.py"
    )
    spec = importlib.util.spec_from_file_location("category_taxonomy_migration", migration_path)
    assert spec and spec.loader
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)

    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.exec_driver_sql(
            """
            CREATE TABLE categories (
                id INTEGER PRIMARY KEY,
                name VARCHAR(100) NOT NULL UNIQUE,
                description TEXT,
                created_at DATETIME NOT NULL,
                updated_at DATETIME NOT NULL
            )
            """
        )
        connection.exec_driver_sql(
            """
            CREATE TABLE assets (
                id INTEGER PRIMARY KEY,
                category_id INTEGER NOT NULL REFERENCES categories(id)
            )
            """
        )
        connection.execute(
            text(
                """
                INSERT INTO categories (id, name, description, created_at, updated_at)
                VALUES (:id, :name, '', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                """
            ),
            [
                {"id": 1, "name": "Desktop Computer"},
                {"id": 2, "name": "System Unit"},
                {"id": 3, "name": "Laptop"},
                {"id": 4, "name": "Monitor"},
                {"id": 5, "name": "Keyboard"},
                {"id": 6, "name": "Mouse"},
                {"id": 7, "name": "Networking Equipment"},
                {"id": 8, "name": "Peripherals"},
                {"id": 9, "name": "Networking"},
                {"id": 10, "name": "Audio/Visual"},
                {"id": 11, "name": "Custom Category"},
            ],
        )
        connection.execute(
            text("INSERT INTO assets (id, category_id) VALUES (:id, :category_id)"),
            [{"id": i, "category_id": i} for i in range(1, 12)],
        )
        operations_context = MigrationContext.configure(connection)
        with Operations.context(operations_context):
            migration.upgrade()

        categories = {
            name: category_id
            for category_id, name in connection.execute(text("SELECT id, name FROM categories")).all()
        }
        asset_categories = dict(connection.execute(text("SELECT id, category_id FROM assets")).all())

    engine.dispose()
    assert set(categories) == {
        "Computers",
        "Monitors & Displays",
        "Peripherals",
        "Networking",
        "Audio/Visual",
        "Components & Parts",
        "Cables & Adapters",
        "Custom Category",
    }
    assert asset_categories[1] == categories["Computers"]
    assert asset_categories[2] == categories["Computers"]
    assert asset_categories[3] == categories["Computers"]
    assert asset_categories[4] == categories["Monitors & Displays"]
    assert asset_categories[5] == categories["Peripherals"]
    assert asset_categories[6] == categories["Peripherals"]
    assert asset_categories[7] == categories["Networking"]
    assert asset_categories[11] == categories["Custom Category"]
