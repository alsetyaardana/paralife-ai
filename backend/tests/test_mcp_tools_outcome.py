import pytest

from app.core.database import SessionLocal, Base, engine as real_engine
from app.models import Activity, Project, Task
from app.features.mcp import tools as mcp_tools

# create_task/create_activity/update_task/update_activity (MCP tools) open
# their own SessionLocal() bound to the app's "real" configured engine, same
# as create_upload_link in test_upload_link.py — see the note there for why
# these tests talk to the real engine directly instead of the TestClient.


Base.metadata.create_all(bind=real_engine)


def _make_project() -> int:
    with SessionLocal() as db:
        project = Project(module="workspace", name="Outcome Wiring Target")
        db.add(project)
        db.commit()
        db.refresh(project)
        return project.id


@pytest.fixture(autouse=True)
def _clean_db():
    Base.metadata.create_all(bind=real_engine)
    with SessionLocal() as db:
        db.query(Task).delete()
        db.query(Activity).delete()
        db.query(Project).delete()
        db.commit()
    yield


def test_create_task_sets_outcome():
    project_id = _make_project()
    result = mcp_tools.create_task(project_id=project_id, title="Task with outcome", outcome="foo")
    with SessionLocal() as db:
        task = db.get(Task, result["id"])
        assert task.outcome == "foo"


def test_update_task_sets_outcome():
    project_id = _make_project()
    created = mcp_tools.create_task(project_id=project_id, title="Task to update")
    with SessionLocal() as db:
        task = db.get(Task, created["id"])
        assert task.outcome is None

    mcp_tools.update_task(id=created["id"], outcome="bar")
    with SessionLocal() as db:
        task = db.get(Task, created["id"])
        assert task.outcome == "bar"


def test_update_task_without_outcome_preserves_existing_value():
    project_id = _make_project()
    created = mcp_tools.create_task(project_id=project_id, title="Task keeps outcome", outcome="keep-me")
    mcp_tools.update_task(id=created["id"], title="renamed")
    with SessionLocal() as db:
        task = db.get(Task, created["id"])
        assert task.outcome == "keep-me"


def test_create_activity_sets_outcome():
    result = mcp_tools.create_activity(module="ardspace", title="Activity with outcome", outcome="foo")
    with SessionLocal() as db:
        activity = db.get(Activity, result["id"])
        assert activity.outcome == "foo"


def test_update_activity_sets_outcome():
    created = mcp_tools.create_activity(module="ardspace", title="Activity to update")
    with SessionLocal() as db:
        activity = db.get(Activity, created["id"])
        assert activity.outcome == ""

    mcp_tools.update_activity(id=created["id"], outcome="bar")
    with SessionLocal() as db:
        activity = db.get(Activity, created["id"])
        assert activity.outcome == "bar"


def test_update_activity_without_outcome_preserves_existing_value():
    created = mcp_tools.create_activity(module="ardspace", title="Activity keeps outcome", outcome="keep-me")
    mcp_tools.update_activity(id=created["id"], title="renamed")
    with SessionLocal() as db:
        activity = db.get(Activity, created["id"])
        assert activity.outcome == "keep-me"
