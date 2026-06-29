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
        },
        "tasks": {
            "activity_type": "VARCHAR(40) NOT NULL DEFAULT 'unknown_task'",
            "deadline": "DATE",
        },
        "activities": {
            "deadline": "DATE",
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
        connection.execute(
            "UPDATE ai_settings SET publish_content_webhook_url=? "
            "WHERE id=1 AND (publish_content_webhook_url='' OR publish_content_webhook_url='https://n8n.alindra.my.id/webhook/publish-now')",
            ("https://n8n.alindra.my.id/webhook/publish-blog",),
        )
        rebuild_status_constraint(connection, "tasks", "ck_task_status")
        rebuild_status_constraint(connection, "activities", "ck_activity_status")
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
