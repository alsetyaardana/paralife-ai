from __future__ import annotations

from ...core.database import SessionLocal
from ...core.dates import utcnow
from ...core.helpers import apply_lifecycle_transition
from ...core.schemas import ActivityIn, ProjectIn, TaskIn, TimeboxPatchIn
from ...models import Activity, Task

from ..ardspace.router import list_areas_all, list_routines_all
from ..command_day.router import command_day, patch_timebox
from ..search.router import search as _search_endpoint
from ..workspace.router import (
    create_activity as _create_activity_endpoint,
    create_project as _create_project_endpoint,
    create_task as _create_task_endpoint,
    list_categories as _list_categories_endpoint,
    list_projects as _list_projects_endpoint,
    list_workspace_items as _list_workspace_items_endpoint,
)

# ── Read tools ─────────────────────────────────────────────────────────────
# Every tool opens and closes its own DB session — these are plain functions
# called directly (not through FastAPI's request cycle), so there is no
# Depends(get_db) to rely on. They call straight into the existing router
# functions (workspace/ardspace/search/command_day have no separate service.py
# layer — the route handlers already contain the reusable logic), passing
# _auth=None since none of the wrapped functions reference that parameter.


def list_projects(module: str | None = None, status: str | None = None) -> dict:
    """List projects, optionally filtered by module ('workspace' or 'ardspace') and status."""
    with SessionLocal() as db:
        return _list_projects_endpoint(module=module, status=status, category_id=None, _auth=None, db=db)


def list_categories(module: str | None = None) -> dict:
    """List categories (workspace only has categories; ardspace does not use them)."""
    with SessionLocal() as db:
        return _list_categories_endpoint(module=module, _auth=None, db=db)


def list_tasks_and_activities(
    module: str | None = None,
    item_type: str = "all",
    status_group: str | None = None,
    overdue: bool = False,
    project_id: int | None = None,
    date_from: str | None = None,
    date_to: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 25,
) -> dict:
    """List tasks and/or activities with filters. status_group: 'open' for all active statuses."""
    with SessionLocal() as db:
        return _list_workspace_items_endpoint(
            page=page,
            page_size=page_size,
            search=search,
            item_type=item_type,
            status=None,
            status_group=status_group,
            overdue=overdue,
            module=module,
            project_id=project_id,
            date_from=date_from,
            date_to=date_to,
            sort="scheduled_date",
            order="asc",
            _auth=None,
            db=db,
        )


def get_command_day(date: str | None = None) -> dict:
    """Get today's (or a given date's) scheduled items, overdue items, and active routines."""
    with SessionLocal() as db:
        return command_day(date=date, _auth=None, db=db)


def list_areas(module: str | None = None, status: str | None = None) -> dict:
    """List Ardspace/Workspace areas (life/work domains that routines and playbooks belong to)."""
    with SessionLocal() as db:
        return list_areas_all(module=module, status=status, _auth=None, db=db)


def list_routines(module: str | None = None, status: str | None = None) -> dict:
    """List recurring routines/habits."""
    with SessionLocal() as db:
        return list_routines_all(module=module, status=status, area_id=None, _auth=None, db=db)


def search_paralife(query: str, entity_type: str | None = None) -> dict:
    """Full-text search across projects, tasks, activities, areas, routines, playbooks, and notes."""
    with SessionLocal() as db:
        return _search_endpoint(
            q=query, page=1, page_size=20, include_completed=True, include_archived=True,
            entity_type=entity_type, _auth=None, db=db,
        )


# ── Write tools ────────────────────────────────────────────────────────────


def create_project(
    module: str,
    name: str,
    category_id: int | None = None,
    deadline: str | None = None,
    description: str = "",
) -> dict:
    """Create a project in 'workspace' or 'ardspace'. Workspace projects require a category_id."""
    with SessionLocal() as db:
        payload = ProjectIn(module=module, category_id=category_id, name=name, description=description, deadline=deadline)
        return _create_project_endpoint(payload=payload, _auth=None, db=db)


def create_task(
    project_id: int,
    title: str,
    quadrant: str = "Q2",
    notes: str = "",
    timebox_date: str | None = None,
    timebox_start: str | None = None,
    timebox_end: str | None = None,
    estimate_minutes: int = 0,
) -> dict:
    """Create a task under an existing project."""
    with SessionLocal() as db:
        payload = TaskIn(
            project_id=project_id, title=title, quadrant=quadrant, notes=notes,
            timebox_date=timebox_date, timebox_start=timebox_start, timebox_end=timebox_end,
            estimate_minutes=estimate_minutes,
        )
        return _create_task_endpoint(payload=payload, _auth=None, db=db)


def create_activity(
    module: str,
    title: str,
    category_id: int | None = None,
    quadrant: str = "Q2",
    notes: str = "",
    timebox_date: str | None = None,
    timebox_start: str | None = None,
    timebox_end: str | None = None,
    estimate_minutes: int = 0,
) -> dict:
    """Create a one-off activity (meeting/admin/task not tied to a project) in 'workspace' or 'ardspace'."""
    with SessionLocal() as db:
        payload = ActivityIn(
            module=module, category_id=category_id, title=title, quadrant=quadrant, notes=notes,
            timebox_date=timebox_date, timebox_start=timebox_start, timebox_end=timebox_end,
            estimate_minutes=estimate_minutes,
        )
        return _create_activity_endpoint(payload=payload, _auth=None, db=db)


def update_status(entity_type: str, id: int, status: str) -> dict:
    """Change the status of a task or activity (e.g. 'todo', 'doing', 'done', 'archived')."""
    allowed_status = {"todo", "pending", "doing", "deferred", "done", "archived"}
    if entity_type not in {"task", "activity"}:
        raise ValueError("entity_type harus 'task' atau 'activity'")
    if status not in allowed_status:
        raise ValueError(f"status tidak valid, harus salah satu dari: {sorted(allowed_status)}")
    with SessionLocal() as db:
        model = Task if entity_type == "task" else Activity
        item = db.get(model, id)
        if not item:
            raise ValueError(f"{entity_type} {id} tidak ditemukan")
        previous_status, previous_timebox_date = item.status, item.timebox_date
        item.status = status
        if status == "done" and entity_type == "task":
            item.progress = 100
        apply_lifecycle_transition(item, previous_status, previous_timebox_date, now=utcnow())
        db.commit()
        return {"ok": True, "entity_type": entity_type, "id": id, "status": item.status}


def update_timebox(
    entity_type: str,
    id: int,
    timebox_date: str | None = None,
    timebox_start: str | None = None,
    timebox_end: str | None = None,
) -> dict:
    """Schedule or reschedule a task/activity to a date and optional time window."""
    with SessionLocal() as db:
        payload = TimeboxPatchIn(timebox_date=timebox_date, timebox_start=timebox_start, timebox_end=timebox_end)
        return patch_timebox(entity_type=entity_type, item_id=id, payload=payload, _auth=None, db=db)
