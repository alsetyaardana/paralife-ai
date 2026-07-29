import sqlite3
from datetime import datetime, timezone
from .config import get_settings

settings = get_settings()

def ensure_lightweight_migrations() -> None:
    migrations = {
        "ai_settings": {
            "encrypted_deepseek_key": "TEXT NOT NULL DEFAULT ''",
            "encrypted_gemini_key": "TEXT NOT NULL DEFAULT ''",
            "encrypted_chatgpt_key": "TEXT NOT NULL DEFAULT ''",
            "custom_api_url": "TEXT NOT NULL DEFAULT ''",
            "encrypted_custom_key": "TEXT NOT NULL DEFAULT ''",
            "ai_capture_mode": "VARCHAR(20) NOT NULL DEFAULT 'direct'",
            "publish_content_webhook_url": "TEXT NOT NULL DEFAULT ''",
            "publish_image_webhook_url": "TEXT NOT NULL DEFAULT ''",
            "notes_blog_migrated_at": "TEXT NOT NULL DEFAULT ''",
            "disabled_mcp_tools": "TEXT NOT NULL DEFAULT ''",
        },
        "tasks": {
            "activity_type": "VARCHAR(40) NOT NULL DEFAULT 'unknown_task'",
            "deadline": "DATE",
            "original_scheduled_date": "DATE",
            "deferred_at": "DATETIME",
            "rescheduled_date": "DATE",
            "completed_at": "DATETIME",
            "outcome": "TEXT",
        },
        "activities": {
            "deadline": "DATE",
            "original_scheduled_date": "DATE",
            "deferred_at": "DATETIME",
            "rescheduled_date": "DATE",
            "completed_at": "DATETIME",
        }
    }
    with sqlite3.connect(settings.database_path) as connection:
        for table, columns in migrations.items():
            existing = {row[1] for row in connection.execute(f"PRAGMA table_info({table})")}
            if not existing:
                continue
            for column, ddl in columns.items():
                if column not in existing:
                    connection.execute(f"ALTER TABLE {table} ADD COLUMN {column} {ddl}")
        # n8n webhook publish was replaced by native GitHub Contents API
        # publish (see backend/app/features/notes/github_publish.py); this
        # migration no longer seeds a stale n8n URL into publish_content_webhook_url.
        # The column itself is left in place (unused) rather than dropped,
        # per migration-safety rules — no destructive schema change.
        rebuild_status_constraint(connection, "tasks", "ck_task_status")
        rebuild_status_constraint(connection, "activities", "ck_activity_status")
        add_deferred_status(connection, "tasks")
        add_deferred_status(connection, "activities")
        merge_workspace_categories(connection)
        consolidate_production_workspace_categories(connection)
        marker = connection.execute("SELECT notes_blog_migrated_at FROM ai_settings WHERE id=1").fetchone()
        if marker is not None and not marker[0]:
            connection.execute(
                "UPDATE notes SET entry_type='draft_blog' "
                "WHERE entry_type NOT IN ('draft_blog','public_blog')"
            )
            connection.execute(
                "UPDATE ai_settings SET notes_blog_migrated_at=? WHERE id=1",
                (datetime.now(timezone.utc).replace(tzinfo=None).isoformat(),),
            )
        connection.commit()


def merge_workspace_categories(connection: sqlite3.Connection) -> None:
    """M5B: consolidate the seeded workspace category taxonomy.

    'Product Knowledge' is renamed to 'Product', and 'Principal' / 'Training'
    are merged into it (their projects/activities are reassigned before the
    now-redundant rows are removed). 'Customer' keeps its name. 'Internal',
    'Event', and 'Administration' are left untouched (owner chose to keep
    them separate rather than force a fit into the canonical set).

    Idempotent: once 'Principal'/'Training'/'Product Knowledge' no longer
    exist under module='workspace', this is a no-op on every subsequent run.
    """
    existing = {row[1] for row in connection.execute("PRAGMA table_info(categories)")}
    if not existing:
        return

    def category_id(name: str) -> int | None:
        row = connection.execute(
            "SELECT id FROM categories WHERE module='workspace' AND name=?", (name,)
        ).fetchone()
        return row[0] if row else None

    target_id = category_id("Product")
    if target_id is None:
        product_knowledge_id = category_id("Product Knowledge")
        if product_knowledge_id is not None:
            connection.execute("UPDATE categories SET name='Product' WHERE id=?", (product_knowledge_id,))
            target_id = product_knowledge_id

    if target_id is None:
        return

    for legacy_name in ("Principal", "Training", "Product Knowledge"):
        legacy_id = category_id(legacy_name)
        if legacy_id is None or legacy_id == target_id:
            continue
        connection.execute("UPDATE projects SET category_id=? WHERE category_id=?", (target_id, legacy_id))
        connection.execute("UPDATE activities SET category_id=? WHERE category_id=?", (target_id, legacy_id))
        connection.execute("DELETE FROM categories WHERE id=?", (legacy_id,))


def _find_category_id(connection: sqlite3.Connection, module: str, name: str) -> int | None:
    row = connection.execute(
        "SELECT id FROM categories WHERE module=? AND name=?", (module, name)
    ).fetchone()
    return row[0] if row else None


def _category_reference_counts(connection: sqlite3.Connection, category_id: int) -> tuple[int, int]:
    project_count = connection.execute(
        "SELECT COUNT(*) FROM projects WHERE category_id=?", (category_id,)
    ).fetchone()[0]
    activity_count = connection.execute(
        "SELECT COUNT(*) FROM activities WHERE category_id=?", (category_id,)
    ).fetchone()[0]
    return project_count, activity_count


def _delete_category_if_unused(connection: sqlite3.Connection, category_id: int) -> None:
    project_count, activity_count = _category_reference_counts(connection, category_id)
    if project_count == 0 and activity_count == 0:
        connection.execute("DELETE FROM categories WHERE id=?", (category_id,))


def _merge_category(
    connection: sqlite3.Connection,
    module: str,
    old_name: str,
    target_name: str,
    create_target_if_missing: bool = False,
) -> None:
    old_id = _find_category_id(connection, module, old_name)
    if old_id is None:
        return

    target_id = _find_category_id(connection, module, target_name)
    if target_id is None:
        if not create_target_if_missing:
            return
        connection.execute(
            "INSERT INTO categories (module, name, color, sort_order, created_at, updated_at) "
            "VALUES (?, ?, '#6C9CFF', 99, datetime('now'), datetime('now'))",
            (module, target_name),
        )
        target_id = connection.execute("SELECT last_insert_rowid()").fetchone()[0]

    if target_id == old_id:
        return

    # Reassign references first — never delete before every reference is moved.
    connection.execute("UPDATE projects SET category_id=? WHERE category_id=?", (target_id, old_id))
    connection.execute("UPDATE activities SET category_id=? WHERE category_id=?", (target_id, old_id))
    _delete_category_if_unused(connection, old_id)


def consolidate_production_workspace_categories(connection: sqlite3.Connection) -> None:
    """M5C: consolidate production Workspace categories to the final 7-category set.

    Customer & Opportunity -> Customer
    Enablement & Training  -> Product
    Internal Operations    -> Internal
    Event & Marketing      -> Event
    Research & Lab         -> Technical (created if it doesn't exist yet)
    Principal & Product, Test Cat -> deleted only if they have zero references

    Preserved untouched: Customer, Product, Internal, Event, Administration,
    Notion Archive. Ardspace categories are not touched (this only ever
    operates on module='workspace').

    Idempotent: every step is a no-op once its source category no longer
    exists, and deletion only happens after reassignment leaves a category
    with zero project/activity references.
    """
    existing = {row[1] for row in connection.execute("PRAGMA table_info(categories)")}
    if not existing:
        return

    module = "workspace"
    _merge_category(connection, module, "Customer & Opportunity", "Customer")
    _merge_category(connection, module, "Enablement & Training", "Product")
    _merge_category(connection, module, "Internal Operations", "Internal")
    _merge_category(connection, module, "Event & Marketing", "Event")
    _merge_category(connection, module, "Research & Lab", "Technical", create_target_if_missing=True)

    for empty_name in ("Principal & Product", "Test Cat"):
        empty_id = _find_category_id(connection, module, empty_name)
        if empty_id is not None:
            _delete_category_if_unused(connection, empty_id)


def add_deferred_status(connection: sqlite3.Connection, table: str) -> None:
    """M6.1: add 'deferred' (Tertunda) as a distinct status value, separate from 'pending'.

    Idempotent: no-op once the table's CHECK constraint already contains the
    'deferred' status value. Checked as the quoted enum literal "'deferred'"
    rather than the bare word "deferred" — this table also has a
    deferred_at column, whose name would otherwise false-positive the guard
    and make this migration a permanent no-op.
    """
    create_sql = connection.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone()
    if not create_sql or "'deferred'" in create_sql[0]:
        return
    original = create_sql[0]
    replacement = original.replace(
        "status IN ('todo','doing','pending','done','archived')",
        "status IN ('todo','doing','pending','deferred','done','archived')",
    )
    if replacement == original:
        return
    existing_indexes = connection.execute(
        "SELECT name, sql FROM sqlite_master WHERE type='index' AND tbl_name=? AND sql IS NOT NULL",
        (table,),
    ).fetchall()
    temp_table = f"{table}_old_deferred_migration"
    connection.execute("PRAGMA foreign_keys=OFF")
    connection.execute(f"ALTER TABLE {table} RENAME TO {temp_table}")
    connection.execute(replacement)
    columns = [row[1] for row in connection.execute(f"PRAGMA table_info({table})")]
    column_list = ", ".join(columns)
    connection.execute(f"INSERT INTO {table} ({column_list}) SELECT {column_list} FROM {temp_table}")
    connection.execute(f"DROP TABLE {temp_table}")
    for _index_name, index_sql in existing_indexes:
        try:
            connection.execute(index_sql)
        except Exception:
            pass
    connection.execute("PRAGMA foreign_keys=ON")


def rebuild_status_constraint(connection: sqlite3.Connection, table: str, constraint_name: str) -> None:
    create_sql = connection.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name=?", (table,)).fetchone()
    if not create_sql or "pending" in create_sql[0]:
        return
    original = create_sql[0]
    replacement = original.replace(
        "status IN ('todo','doing','done','archived')",
        "status IN ('todo','doing','pending','done','archived')",
    )
    # in case 'archived' was missing too
    replacement = replacement.replace(
        "status IN ('todo','doing','done')",
        "status IN ('todo','doing','pending','done','archived')",
    )
    if replacement == original:
        return
    # Bug #11 fix: simpan daftar index sebelum migrasi tabel agar bisa direkonstruksi setelahnya
    existing_indexes = connection.execute(
        "SELECT name, sql FROM sqlite_master WHERE type='index' AND tbl_name=? AND sql IS NOT NULL",
        (table,),
    ).fetchall()
    temp_table = f"{table}_old_status_migration"
    connection.execute("PRAGMA foreign_keys=OFF")
    connection.execute(f"ALTER TABLE {table} RENAME TO {temp_table}")
    connection.execute(replacement)
    columns = [row[1] for row in connection.execute(f"PRAGMA table_info({table})")]
    column_list = ", ".join(columns)
    connection.execute(f"INSERT INTO {table} ({column_list}) SELECT {column_list} FROM {temp_table}")
    connection.execute(f"DROP TABLE {temp_table}")
    # Rekonstruksi index yang hilang akibat rename tabel
    for _index_name, index_sql in existing_indexes:
        try:
            connection.execute(index_sql)
        except Exception:
            pass  # abaikan jika index sudah ada atau SQL tidak valid
    connection.execute("PRAGMA foreign_keys=ON")
