from datetime import date, datetime, timezone

from sqlalchemy import text

from app.core.database import engine
from app.core.dates import business_today
from app.models import Activity, Area, Category, Project, Routine, RoutineLog, Task


def test_sqlite_wal_enabled_for_configured_database():
    with engine.connect() as connection:
        journal_mode = connection.execute(text("PRAGMA journal_mode")).scalar()
    assert journal_mode == "wal"


def test_business_today_uses_wib_boundary():
    late_utc = datetime(2026, 6, 28, 18, 0, tzinfo=timezone.utc)
    assert business_today(late_utc).isoformat() == "2026-06-29"


def seed_command_day(db_session):
    category = Category(module="workspace", name="M3", sort_order=1)
    project = Project(module="workspace", category=category, name="Backend Foundation", status="active")
    task = Task(
        project=project,
        title="Build read APIs",
        quadrant="Q2",
        status="todo",
        deadline=date(2026, 6, 30),
        timebox_date=date(2026, 6, 29),
        timebox_start="09:00",
        timebox_end="10:00",
        estimate_minutes=60,
    )
    activity = Activity(
        module="workspace",
        category=category,
        title="Review bootstrap",
        status="todo",
        deadline=date(2026, 6, 30),
        timebox_date=date(2026, 6, 29),
        timebox_start="10:00",
        timebox_end="10:30",
        estimate_minutes=30,
    )
    area = Area(module="ardspace", name="Health", status="active")
    routine = Routine(module="ardspace", area=area, title="Morning check", cadence="daily", status="active")
    overdue_task = Task(
        project=project,
        title="Close yesterday",
        quadrant="Q1",
        status="todo",
        timebox_date=date(2026, 6, 28),
        timebox_start="16:00",
        timebox_end="16:30",
        estimate_minutes=30,
    )
    routine_log = RoutineLog(routine=routine, done_date=date(2026, 6, 29), notes="done")
    db_session.add_all([category, project, task, activity, overdue_task, area, routine, routine_log])
    db_session.commit()
    return task, activity, routine


def test_command_day_and_timeboxes(auth_client, db_session):
    client, _csrf = auth_client
    task, activity, _routine = seed_command_day(db_session)

    command_day = client.get("/api/command-day?date=2026-06-29")
    assert command_day.status_code == 200
    payload = command_day.json()
    assert payload["date"] == "2026-06-29"
    assert [item["entity_type"] for item in payload["timeboxes"]] == ["task", "activity"]
    assert payload["timeboxes"][0]["id"] == task.id
    assert payload["timeboxes"][0]["deadline"] == "2026-06-30"
    assert payload["timeboxes"][1]["id"] == activity.id
    assert payload["overdue"][0]["title"] == "Close yesterday"
    assert payload["routines"][0]["title"] == "Morning check"
    assert payload["routine_logs"][0]["routine_id"] == payload["routines"][0]["id"]

    timeboxes = client.get("/api/timeboxes?date=2026-06-29")
    assert timeboxes.status_code == 200
    assert [item["title"] for item in timeboxes.json()["items"]] == ["Build read APIs", "Review bootstrap"]


def test_read_only_workspace_and_ardspace_lists(auth_client, db_session):
    client, _csrf = auth_client
    task, _activity, routine = seed_command_day(db_session)

    projects = client.get("/api/workspace/projects")
    assert projects.status_code == 200
    assert projects.json()["projects"][0]["name"] == "Backend Foundation"

    tasks = client.get("/api/workspace/tasks")
    assert tasks.status_code == 200
    assert tasks.json()["tasks"][0]["id"] == task.id
    assert tasks.json()["tasks"][0]["project_name"] == "Backend Foundation"

    activities = client.get("/api/workspace/activities")
    assert activities.status_code == 200
    assert activities.json()["activities"][0]["title"] == "Review bootstrap"
    assert activities.json()["activities"][0]["deadline"] == "2026-06-30"

    routines = client.get("/api/ardspace/routines")
    assert routines.status_code == 200
    assert routines.json()["routines"][0]["id"] == routine.id


def test_new_android_api_error_shape(auth_client):
    client, _csrf = auth_client
    response = client.get("/api/timeboxes?date=not-a-date")
    assert response.status_code == 400
    assert response.json() == {
        "detail": {
            "error": {
                "code": "invalid_date",
                "message": "Tanggal harus YYYY-MM-DD",
            }
        }
    }


def test_bootstrap_and_web_auth_still_work(auth_client, client, test_user):
    auth, _csrf = auth_client
    bootstrap = auth.get("/api/bootstrap")
    assert bootstrap.status_code == 200
    assert "csrf_token" in bootstrap.json()

    login = client.post(
        "/login",
        data={"username": "testuser", "password": "password123"},
        follow_redirects=False,
    )
    assert login.status_code == 303
    assert login.headers["location"] == "/app"
