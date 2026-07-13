import sqlite3

from app.core.migrations import add_deferred_status


def _legacy_tasks_db(path: str) -> None:
    conn = sqlite3.connect(path)
    conn.execute(
        """
        CREATE TABLE tasks (
            id INTEGER PRIMARY KEY,
            project_id INTEGER NOT NULL,
            title VARCHAR(240) NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'todo',
            CONSTRAINT ck_task_status CHECK (status IN ('todo','doing','pending','done','archived'))
        )
        """
    )
    conn.execute("CREATE INDEX ix_tasks_project_id ON tasks(project_id)")
    conn.execute("INSERT INTO tasks (id, project_id, title, status) VALUES (1, 1, 'Legacy', 'todo')")
    conn.commit()
    conn.close()


def test_add_deferred_status_allows_new_value(tmp_path):
    db_path = str(tmp_path / "legacy.db")
    _legacy_tasks_db(db_path)

    with sqlite3.connect(db_path) as connection:
        add_deferred_status(connection, "tasks")
        connection.commit()

    with sqlite3.connect(db_path) as connection:
        # Existing row survives the table rebuild.
        row = connection.execute("SELECT title, status FROM tasks WHERE id=1").fetchone()
        assert row == ("Legacy", "todo")
        # New status value is now accepted.
        connection.execute("INSERT INTO tasks (id, project_id, title, status) VALUES (2, 1, 'Deferred one', 'deferred')")
        # Index survived the rebuild.
        indexes = {r[0] for r in connection.execute("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='tasks'")}
        assert "ix_tasks_project_id" in indexes


def test_add_deferred_status_is_idempotent(tmp_path):
    db_path = str(tmp_path / "legacy.db")
    _legacy_tasks_db(db_path)

    with sqlite3.connect(db_path) as connection:
        add_deferred_status(connection, "tasks")
        add_deferred_status(connection, "tasks")  # second run must be a no-op, not an error
        connection.commit()

    with sqlite3.connect(db_path) as connection:
        row = connection.execute("SELECT title FROM tasks WHERE id=1").fetchone()
        assert row == ("Legacy",)


def _tasks_db_with_deferred_columns_but_old_constraint(path: str) -> None:
    """Mimics the real post-ALTER-TABLE state: the deferred_at/etc columns
    already exist (added by the plain ALTER TABLE step), but the CHECK
    constraint has not been rebuilt yet to allow the 'deferred' value."""
    conn = sqlite3.connect(path)
    conn.execute(
        """
        CREATE TABLE tasks (
            id INTEGER PRIMARY KEY,
            project_id INTEGER NOT NULL,
            title VARCHAR(240) NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'todo',
            original_scheduled_date DATE, deferred_at DATETIME, rescheduled_date DATE, completed_at DATETIME,
            CONSTRAINT ck_task_status CHECK (status IN ('todo','doing','pending','done','archived'))
        )
        """
    )
    conn.execute("INSERT INTO tasks (id, project_id, title, status) VALUES (1, 1, 'Legacy', 'todo')")
    conn.commit()
    conn.close()


def test_add_deferred_status_not_fooled_by_deferred_at_column_name(tmp_path):
    """Regression: the bare substring check `"deferred" in create_sql` used to
    false-positive on the deferred_at column name itself (added by the plain
    ALTER TABLE step that runs before this function), permanently no-op-ing
    the constraint rebuild and leaving 'deferred' un-insertable in production."""
    db_path = str(tmp_path / "legacy.db")
    _tasks_db_with_deferred_columns_but_old_constraint(db_path)

    with sqlite3.connect(db_path) as connection:
        add_deferred_status(connection, "tasks")
        connection.commit()

    with sqlite3.connect(db_path) as connection:
        # Must not raise IntegrityError now that the constraint is rebuilt.
        connection.execute("INSERT INTO tasks (id, project_id, title, status) VALUES (2, 1, 'Now deferrable', 'deferred')")
        row = connection.execute("SELECT title FROM tasks WHERE id=1").fetchone()
        assert row == ("Legacy",)
