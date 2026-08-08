from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from markdown_it import MarkdownIt
from sqlalchemy import func, literal, or_, select, union_all
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context, require_csrf
from ...core.database import get_db
from ...core.dates import business_day_bounds_utc, business_today, parse_business_date, utcnow
from ...core.helpers import apply_lifecycle_transition, d, delete_entity_attachments, dt, ensure_category, validate_module
from ...core.schemas import ActivityIn, CategoryIn, ProjectIn, ReportArchiveIn, TaskIn
from ...core.serializers import (
    serialize_activity, serialize_category, serialize_project, serialize_task
)
from ...models import Activity, Category, Project, Task

router = APIRouter(tags=["workspace"])

WORKSPACE_ITEM_STATUSES = {"todo", "pending", "doing", "deferred", "done", "archived"}
WORKSPACE_ITEM_SORT_COLUMNS = {"scheduled_date", "updated_at", "title"}
WORKSPACE_ITEM_STATUS_GROUPS = {"open": ("todo", "pending", "doing", "deferred")}
WORKSPACE_ITEM_OVERDUE_STATUSES = ("todo", "pending", "doing")
RELATION_OPTION_MAX_PAGE_SIZE = 50


# ── Read endpoints ────────────────────────────────────────────────────────────

@router.get("/api/categories")
def list_categories(
    module: str | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    q = select(Category).order_by(Category.sort_order, Category.id)
    if module:
        q = q.where(Category.module == module)
    return {"categories": [serialize_category(c) for c in db.scalars(q).all()]}


@router.get("/api/categories/options")
def list_category_options(
    module: str = Query(...),
    search: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=RELATION_OPTION_MAX_PAGE_SIZE),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    validate_module(module)
    q = select(Category).where(Category.module == module)
    if search:
        q = q.where(Category.name.ilike(f"%{search}%"))
    rows, effective_page, total, total_pages = _relation_options_page(
        q, (func.lower(Category.name).asc(), Category.id.asc()), page, page_size, db
    )
    return {
        "items": [{"id": c.id, "name": c.name, "color": c.color} for c in rows],
        "page": effective_page,
        "page_size": page_size,
        "total": total,
        "total_pages": total_pages,
        "has_more": effective_page < total_pages,
    }


@router.get("/api/projects")
def list_projects(
    module: str | None = Query(default=None),
    status: str | None = Query(default=None),
    category_id: int | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    q = select(Project).order_by(Project.sort_order, Project.id)
    if module:
        q = q.where(Project.module == module)
    if status:
        q = q.where(Project.status == status)
    if category_id is not None:
        q = q.where(Project.category_id == category_id)
    return {"projects": [serialize_project(p) for p in db.scalars(q).unique().all()]}


def _relation_options_page(q, order_by, page: int, page_size: int, db: Session):
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    total_pages = (total + page_size - 1) // page_size if total else 0
    effective_page = min(page, total_pages) if total_pages else 1
    rows = (
        db.scalars(q.order_by(*order_by).limit(page_size).offset((effective_page - 1) * page_size))
        .unique()
        .all()
    )
    return rows, effective_page, total, total_pages


# NOTE: must be registered before /api/projects/{item_id} — otherwise "options"
# gets matched as item_id and 422s on int conversion instead of reaching here.
@router.get("/api/projects/options")
def list_project_options(
    module: str = Query(...),
    search: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=RELATION_OPTION_MAX_PAGE_SIZE),
    include_archived: bool = Query(default=False),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    validate_module(module)
    q = select(Project).where(Project.module == module)
    if not include_archived:
        q = q.where(Project.status != "archived")
    if search:
        q = q.where(Project.name.ilike(f"%{search}%"))
    rows, effective_page, total, total_pages = _relation_options_page(
        q, (func.lower(Project.name).asc(), Project.id.asc()), page, page_size, db
    )
    return {
        "items": [{"id": p.id, "name": p.name, "status": p.status} for p in rows],
        "page": effective_page,
        "page_size": page_size,
        "total": total,
        "total_pages": total_pages,
        "has_more": effective_page < total_pages,
    }


@router.get("/api/projects/{item_id}")
def get_project(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Project, item_id)
    if not item:
        raise HTTPException(404, "Project tidak ditemukan")
    return serialize_project(item)


@router.get("/api/tasks")
def list_tasks(
    module: str | None = Query(default=None),
    project_id: int | None = Query(default=None),
    status: str | None = Query(default=None),
    quadrant: str | None = Query(default=None),
    timebox_date: str | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    if module is not None:
        validate_module(module)
    q = select(Task).join(Task.project).order_by(Task.sort_order, Task.id)
    if module:
        q = q.where(Project.module == module)
    if project_id is not None:
        q = q.where(Task.project_id == project_id)
    if status:
        q = q.where(Task.status == status)
    if quadrant:
        q = q.where(Task.quadrant == quadrant)
    if timebox_date:
        q = q.where(Task.timebox_date == timebox_date)
    if date_from:
        q = q.where(Task.timebox_date >= date_from)
    if date_to:
        q = q.where(Task.timebox_date <= date_to)
    tasks = db.scalars(q).all()
    result = []
    for t in tasks:
        data = serialize_task(t)
        data["project_name"] = t.project.name if t.project else ""
        data["module"] = t.project.module if t.project else "workspace"
        result.append(data)
    return {"tasks": result}


@router.get("/api/tasks/{item_id}")
def get_task(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Task, item_id)
    if not item:
        raise HTTPException(404, "Task tidak ditemukan")
    data = serialize_task(item)
    data["project_name"] = item.project.name if item.project else ""
    data["module"] = item.project.module if item.project else "workspace"
    return data


@router.get("/api/activities")
def list_activities(
    module: str | None = Query(default=None),
    status: str | None = Query(default=None),
    category_id: int | None = Query(default=None),
    quadrant: str | None = Query(default=None),
    timebox_date: str | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    q = select(Activity).order_by(Activity.timebox_date.desc().nullslast(), Activity.id.desc())
    if module:
        q = q.where(Activity.module == module)
    if status:
        q = q.where(Activity.status == status)
    if category_id is not None:
        q = q.where(Activity.category_id == category_id)
    if quadrant:
        q = q.where(Activity.quadrant == quadrant)
    if timebox_date:
        q = q.where(Activity.timebox_date == timebox_date)
    if date_from:
        q = q.where(Activity.timebox_date >= date_from)
    if date_to:
        q = q.where(Activity.timebox_date <= date_to)
    result = []
    for a in db.scalars(q).unique().all():
        data = serialize_activity(a)
        data["category_name"] = a.category.name if a.category else None
        result.append(data)
    return {"activities": result}


@router.get("/api/activities/{item_id}")
def get_activity(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Activity, item_id)
    if not item:
        raise HTTPException(404, "Activity tidak ditemukan")
    data = serialize_activity(item)
    data["category_name"] = item.category.name if item.category else None
    return data


# ── Unified Task & Activity read endpoint (M2) ────────────────────────────────
# Read-only normalized projection over Task + Activity. Create/update stay on
# the entity-specific endpoints above — this never writes, and Task/Activity
# remain separate tables/models. See docs/web/CURRENT_STATE.md.

def _task_items_query(*, module: str | None, status: str | None, status_group: str | None, overdue: bool, project_id: int | None, search: str | None, date_from: str | None, date_to: str | None):
    q = (
        select(
            Task.id.label("id"),
            literal("task").label("item_type"),
            Task.title.label("title"),
            Task.status.label("status"),
            Project.module.label("module"),
            Task.project_id.label("project_id"),
            Project.name.label("project_name"),
            Task.timebox_date.label("scheduled_date"),
            Task.completed_at.label("completed_at"),
            Task.original_scheduled_date.label("original_scheduled_date"),
            Task.deferred_at.label("deferred_at"),
            Task.rescheduled_date.label("rescheduled_date"),
            Task.notes.label("notes_preview"),
            Task.outcome.label("outcome_preview"),
            Task.created_at.label("created_at"),
            Task.updated_at.label("updated_at"),
        )
        .join(Task.project)
    )
    if project_id is not None:
        q = q.where(Task.project_id == project_id)
    if module:
        q = q.where(Project.module == module)
    if overdue:
        # Overdue is its own self-contained semantic (see WORKSPACE_ITEM_OVERDUE_STATUSES):
        # a scheduled, not-yet-past-due-date active task. Deferred/done/archived are
        # intentionally excluded — deferred was deliberately taken off the active plan,
        # done/archived are no longer in the active workflow at all.
        q = q.where(
            Task.status.in_(WORKSPACE_ITEM_OVERDUE_STATUSES),
            Task.timebox_date.is_not(None),
            Task.timebox_date < business_today(),
        )
    elif status:
        q = q.where(Task.status == status)
    elif status_group:
        q = q.where(Task.status.in_(WORKSPACE_ITEM_STATUS_GROUPS[status_group]))
    else:
        q = q.where(Task.status != "archived")
    if date_from:
        q = q.where(Task.timebox_date >= date_from)
    if date_to:
        q = q.where(Task.timebox_date <= date_to)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Task.title.ilike(like), Task.notes.ilike(like), Task.outcome.ilike(like), Project.name.ilike(like)))
    return q


def _activity_items_query(*, module: str | None, status: str | None, status_group: str | None, project_id: int | None, search: str | None, date_from: str | None, date_to: str | None):
    if project_id is not None:
        # Activities have no project relation — a project filter can never match one.
        return None
    q = select(
        Activity.id.label("id"),
        literal("activity").label("item_type"),
        Activity.title.label("title"),
        Activity.status.label("status"),
        Activity.module.label("module"),
        literal(None).label("project_id"),
        literal(None).label("project_name"),
        Activity.timebox_date.label("scheduled_date"),
        Activity.completed_at.label("completed_at"),
        Activity.original_scheduled_date.label("original_scheduled_date"),
        Activity.deferred_at.label("deferred_at"),
        Activity.rescheduled_date.label("rescheduled_date"),
        Activity.notes.label("notes_preview"),
        Activity.outcome.label("outcome_preview"),
        Activity.created_at.label("created_at"),
        Activity.updated_at.label("updated_at"),
    )
    if module:
        q = q.where(Activity.module == module)
    if status:
        q = q.where(Activity.status == status)
    elif status_group:
        q = q.where(Activity.status.in_(WORKSPACE_ITEM_STATUS_GROUPS[status_group]))
    else:
        q = q.where(Activity.status != "archived")
    if date_from:
        q = q.where(Activity.timebox_date >= date_from)
    if date_to:
        q = q.where(Activity.timebox_date <= date_to)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Activity.title.ilike(like), Activity.notes.ilike(like), Activity.outcome.ilike(like)))
    return q


@router.get("/api/workspace/items")
def list_workspace_items(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    search: str | None = Query(default=None),
    item_type: str = Query(default="all"),
    status: str | None = Query(default=None),
    status_group: str | None = Query(default=None),
    overdue: bool = Query(default=False),
    module: str | None = Query(default=None),
    project_id: int | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    sort: str = Query(default="scheduled_date"),
    order: str = Query(default="asc"),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    if module is not None:
        validate_module(module)
    if item_type not in ("all", "task", "activity"):
        item_type = "all"
    if status is not None and status not in WORKSPACE_ITEM_STATUSES:
        status = None
    if status_group is not None and status_group not in WORKSPACE_ITEM_STATUS_GROUPS:
        status_group = None
    if status is not None and status_group is not None:
        # Ambiguous — reject rather than silently pick a winner (a URL that looks
        # like it filters on both would otherwise mislead whoever reads it later).
        raise HTTPException(422, "Kirim salah satu: status atau status_group, tidak keduanya")
    if overdue and item_type != "task":
        raise HTTPException(422, "overdue=true hanya berlaku untuk item_type=task")
    if sort not in WORKSPACE_ITEM_SORT_COLUMNS:
        sort = "scheduled_date"
    order = "desc" if order == "desc" else "asc"

    subqueries = []
    if item_type in ("all", "task"):
        subqueries.append(
            _task_items_query(module=module, status=status, status_group=status_group, overdue=overdue, project_id=project_id, search=search, date_from=date_from, date_to=date_to)
        )
    if item_type in ("all", "activity"):
        activity_query = _activity_items_query(module=module, status=status, status_group=status_group, project_id=project_id, search=search, date_from=date_from, date_to=date_to)
        if activity_query is not None:
            subqueries.append(activity_query)

    empty = {"items": [], "page": page, "page_size": page_size, "total": 0, "total_pages": 0}
    if not subqueries:
        return empty

    unioned = subqueries[0] if len(subqueries) == 1 else union_all(*subqueries)
    unioned = unioned.subquery()

    total = db.scalar(select(func.count()).select_from(unioned)) or 0
    if total == 0:
        return empty

    total_pages = (total + page_size - 1) // page_size
    effective_page = min(page, total_pages)

    primary_col = getattr(unioned.c, sort)
    primary_order = primary_col.desc() if order == "desc" else primary_col.asc()
    stmt = (
        select(unioned)
        .order_by(primary_col.is_(None).asc(), primary_order, unioned.c.item_type.asc(), unioned.c.id.asc())
        .limit(page_size)
        .offset((effective_page - 1) * page_size)
    )
    rows = db.execute(stmt).mappings().all()

    items = []
    for row in rows:
        item = dict(row)
        for key in ("scheduled_date", "original_scheduled_date", "rescheduled_date"):
            if isinstance(item.get(key), date):
                item[key] = d(item[key])
        for key in ("completed_at", "deferred_at", "created_at", "updated_at"):
            if isinstance(item.get(key), datetime):
                item[key] = dt(item[key])
        items.append(item)

    return {"items": items, "page": effective_page, "page_size": page_size, "total": total, "total_pages": total_pages}


md = MarkdownIt("commonmark", {"html": False, "linkify": True, "typographer": True, "breaks": True})

@router.post("/api/categories")
def create_category(payload: CategoryIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    if payload.module != "workspace":
        raise HTTPException(400, "Kategori hanya dipakai di Workspace")
    item = Category(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_category(item)

@router.put("/api/categories/{item_id}")
def update_category(item_id: int, payload: CategoryIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Category, item_id)
    if not item:
        raise HTTPException(404, "Kategori tidak ditemukan")
    item.name, item.color = payload.name, payload.color
    db.commit()
    return serialize_category(item)

@router.delete("/api/categories/{item_id}")
def delete_category(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Category, item_id)
    if not item:
        raise HTTPException(404, "Kategori tidak ditemukan")
    used = db.scalar(select(func.count(Project.id)).where(Project.category_id == item_id)) or db.scalar(
        select(func.count(Activity.id)).where(Activity.category_id == item_id)
    )
    if used:
        raise HTTPException(409, "Kategori masih berisi project atau activity")
    db.delete(item)
    db.commit()
    return {"ok": True}

@router.post("/api/projects")
def create_project(payload: ProjectIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    ensure_category(db, payload.module, payload.category_id)
    data = payload.model_dump()
    if payload.module == "ardspace":
        data["category_id"] = None
    item = Project(**data)
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_project(item)

@router.put("/api/projects/{item_id}")
def update_project(item_id: int, payload: ProjectIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Project, item_id)
    if not item:
        raise HTTPException(404, "Project tidak ditemukan")
    validate_module(payload.module)
    if payload.module != item.module:
        raise HTTPException(400, "Module Project tidak dapat diubah")
    ensure_category(db, item.module, payload.category_id)
    for key, value in payload.model_dump(exclude={"module"}).items():
        setattr(item, key, value)
    if item.module == "ardspace":
        item.category_id = None
    db.commit()
    return serialize_project(item)

@router.delete("/api/projects/{item_id}")
def delete_project(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Project, item_id)
    if not item:
        raise HTTPException(404, "Project tidak ditemukan")
    delete_entity_attachments(db, "project", item_id)
    for task in item.tasks:
        delete_entity_attachments(db, "task", task.id)
    db.delete(item)
    db.commit()
    return {"ok": True}

@router.post("/api/tasks")
def create_task(payload: TaskIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    project = db.get(Project, payload.project_id)
    if not project:
        raise HTTPException(404, "Project tidak ditemukan")
    if payload.module is not None:
        validate_module(payload.module)
        if project.module != payload.module:
            raise HTTPException(400, "Project tidak berada di module Task yang dipilih")
    data = payload.model_dump()
    data.pop("module", None)
    if data["status"] == "done":
        data["progress"] = 100
    item = Task(**data)
    apply_lifecycle_transition(item, previous_status="todo", previous_timebox_date=None, now=utcnow())
    db.add(item)
    db.commit()
    db.refresh(item)
    data = serialize_task(item)
    data["project_name"] = project.name
    data["module"] = project.module
    return data

@router.put("/api/tasks/{item_id}")
def update_task(item_id: int, payload: TaskIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Task, item_id)
    if not item:
        raise HTTPException(404, "Task tidak ditemukan")
    project = db.get(Project, payload.project_id)
    if not project:
        raise HTTPException(404, "Project tidak ditemukan")
    if payload.module is not None:
        validate_module(payload.module)
        if project.module != payload.module:
            raise HTTPException(400, "Project tidak berada di module Task yang dipilih")
    previous_status, previous_timebox_date = item.status, item.timebox_date
    data = payload.model_dump()
    data.pop("module", None)
    if data["status"] == "done":
        data["progress"] = 100
    for key, value in data.items():
        setattr(item, key, value)
    apply_lifecycle_transition(item, previous_status, previous_timebox_date, now=utcnow())
    db.commit()
    data = serialize_task(item)
    data["project_name"] = project.name
    data["module"] = project.module
    return data

@router.delete("/api/tasks/{item_id}")
def delete_task(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Task, item_id)
    if not item:
        raise HTTPException(404, "Task tidak ditemukan")
    delete_entity_attachments(db, "task", item_id)
    db.delete(item)
    db.commit()
    return {"ok": True}

@router.get("/api/tasks/{item_id}/preview")
def preview_task(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Task, item_id)
    if not item:
        raise HTTPException(404, "Task tidak ditemukan")
    return {
        "id": item.id,
        "title": item.title,
        "notes_html": md.render(item.notes or ""),
        "outcome_html": md.render(item.outcome or ""),
    }

@router.post("/api/activities")
def create_activity(payload: ActivityIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    ensure_category(db, payload.module, payload.category_id)
    data = payload.model_dump()
    if payload.module == "ardspace":
        data["category_id"] = None
    item = Activity(**data)
    apply_lifecycle_transition(item, previous_status="todo", previous_timebox_date=None, now=utcnow())
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_activity(item)

@router.put("/api/activities/{item_id}")
def update_activity(item_id: int, payload: ActivityIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Activity, item_id)
    if not item:
        raise HTTPException(404, "Activity tidak ditemukan")
    previous_status, previous_timebox_date = item.status, item.timebox_date
    validate_module(payload.module)
    ensure_category(db, payload.module, payload.category_id)
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    if payload.module == "ardspace":
        item.category_id = None
    apply_lifecycle_transition(item, previous_status, previous_timebox_date, now=utcnow())
    db.commit()
    return serialize_activity(item)

@router.delete("/api/activities/{item_id}")
def delete_activity(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Activity, item_id)
    if not item:
        raise HTTPException(404, "Activity tidak ditemukan")
    delete_entity_attachments(db, "activity", item_id)
    db.delete(item)
    db.commit()
    return {"ok": True}

@router.get("/api/activities/{item_id}/preview")
def preview_activity(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Activity, item_id)
    if not item:
        raise HTTPException(404, "Activity tidak ditemukan")
    return {
        "id": item.id,
        "title": item.title,
        "notes_html": md.render(item.notes or ""),
        "outcome_html": md.render(item.outcome or ""),
    }


# ── Workspace Report (M4) ──────────────────────────────────────────────────
# Reporting inbox: Task/Activity with status='done' and completed_at set,
# filtered/sorted by completed_at (not scheduled_date/created_at/updated_at).
# Archived items never appear here — archiving is the "reviewed" step out of
# this inbox. Read-only projection over the same Task/Activity tables; no new
# entity. Bulk archive below is the only write action tied to this page.

REPORT_SORT_COLUMNS = {"completed_at", "title"}


def _apply_report_period_filter(q, completed_at_column, date_from: str | None, date_to: str | None):
    # completed_at is stored as naive UTC (see utcnow()), while date_from/date_to are
    # business-timezone (Asia/Jakarta) calendar dates — the same "today" the rest of the
    # app uses via business_today(). Comparing completed_at's raw UTC calendar date against
    # a business date (e.g. via SQL date()) is wrong for part of every day (the UTC-to-
    # business-timezone offset window); convert the business day boundaries to UTC instants
    # instead and filter the UTC timestamp against those.
    if date_from:
        try:
            start_utc, _ = business_day_bounds_utc(parse_business_date(date_from))
            q = q.where(completed_at_column >= start_utc)
        except ValueError:
            pass
    if date_to:
        try:
            _, end_utc = business_day_bounds_utc(parse_business_date(date_to))
            q = q.where(completed_at_column <= end_utc)
        except ValueError:
            pass
    return q


def _report_task_query(*, module: str | None, project_id: int | None, search: str | None, date_from: str | None, date_to: str | None):
    q = (
        select(
            Task.id.label("id"),
            literal("task").label("item_type"),
            Task.title.label("title"),
            Task.status.label("status"),
            Project.module.label("module"),
            Task.project_id.label("project_id"),
            Project.name.label("project_name"),
            Task.timebox_date.label("scheduled_date"),
            Task.completed_at.label("completed_at"),
            Task.notes.label("notes_preview"),
            Task.outcome.label("outcome_preview"),
            Task.created_at.label("created_at"),
            Task.updated_at.label("updated_at"),
        )
        .join(Task.project)
        .where(Task.status == "done", Task.completed_at.is_not(None))
    )
    if project_id is not None:
        q = q.where(Task.project_id == project_id)
    if module:
        q = q.where(Project.module == module)
    q = _apply_report_period_filter(q, Task.completed_at, date_from, date_to)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Task.title.ilike(like), Task.notes.ilike(like), Task.outcome.ilike(like), Project.name.ilike(like)))
    return q


def _report_activity_query(*, module: str | None, project_id: int | None, search: str | None, date_from: str | None, date_to: str | None):
    if project_id is not None:
        # Activities have no project relation — a project filter can never match one.
        return None
    q = select(
        Activity.id.label("id"),
        literal("activity").label("item_type"),
        Activity.title.label("title"),
        Activity.status.label("status"),
        Activity.module.label("module"),
        literal(None).label("project_id"),
        literal(None).label("project_name"),
        Activity.timebox_date.label("scheduled_date"),
        Activity.completed_at.label("completed_at"),
        Activity.notes.label("notes_preview"),
        Activity.outcome.label("outcome_preview"),
        Activity.created_at.label("created_at"),
        Activity.updated_at.label("updated_at"),
    ).where(Activity.status == "done", Activity.completed_at.is_not(None))
    if module:
        q = q.where(Activity.module == module)
    q = _apply_report_period_filter(q, Activity.completed_at, date_from, date_to)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Activity.title.ilike(like), Activity.notes.ilike(like), Activity.outcome.ilike(like)))
    return q


@router.get("/api/workspace/report")
def get_workspace_report(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    search: str | None = Query(default=None),
    item_type: str = Query(default="all"),
    module: str | None = Query(default=None),
    project_id: int | None = Query(default=None),
    date_from: str | None = Query(default=None),
    date_to: str | None = Query(default=None),
    sort: str = Query(default="completed_at"),
    order: str = Query(default="desc"),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    if item_type not in ("all", "task", "activity"):
        item_type = "all"
    if sort not in REPORT_SORT_COLUMNS:
        sort = "completed_at"
    order = "asc" if order == "asc" else "desc"

    subqueries = []
    if item_type in ("all", "task"):
        subqueries.append(_report_task_query(module=module, project_id=project_id, search=search, date_from=date_from, date_to=date_to))
    if item_type in ("all", "activity"):
        activity_query = _report_activity_query(module=module, project_id=project_id, search=search, date_from=date_from, date_to=date_to)
        if activity_query is not None:
            subqueries.append(activity_query)

    empty = {"items": [], "page": page, "page_size": page_size, "total": 0, "total_pages": 0}
    if not subqueries:
        return empty

    unioned = subqueries[0] if len(subqueries) == 1 else union_all(*subqueries)
    unioned = unioned.subquery()

    total = db.scalar(select(func.count()).select_from(unioned)) or 0
    if total == 0:
        return empty

    total_pages = (total + page_size - 1) // page_size
    effective_page = min(page, total_pages)

    primary_col = getattr(unioned.c, sort)
    primary_order = primary_col.desc() if order == "desc" else primary_col.asc()
    stmt = (
        select(unioned)
        .order_by(primary_col.is_(None).asc(), primary_order, unioned.c.item_type.asc(), unioned.c.id.asc())
        .limit(page_size)
        .offset((effective_page - 1) * page_size)
    )
    rows = db.execute(stmt).mappings().all()

    items = []
    for row in rows:
        item = dict(row)
        if isinstance(item.get("scheduled_date"), date):
            item["scheduled_date"] = d(item["scheduled_date"])
        for key in ("completed_at", "created_at", "updated_at"):
            if isinstance(item.get(key), datetime):
                item[key] = dt(item[key])
        items.append(item)

    return {"items": items, "page": effective_page, "page_size": page_size, "total": total, "total_pages": total_pages}


@router.post("/api/workspace/report/archive")
def bulk_archive_report_items(payload: ReportArchiveIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    archived: list[dict] = []
    failed: list[dict] = []
    now = utcnow()

    for entry in payload.items:
        if entry.item_type == "task":
            model = Task
        elif entry.item_type == "activity":
            model = Activity
        else:
            failed.append({"item_type": entry.item_type, "id": entry.id, "reason": "item_type tidak valid"})
            continue

        obj = db.get(model, entry.id)
        if obj is None:
            failed.append({"item_type": entry.item_type, "id": entry.id, "reason": "Item tidak ditemukan"})
            continue
        if obj.status != "done":
            failed.append({"item_type": entry.item_type, "id": entry.id, "reason": "Item belum berstatus Selesai"})
            continue

        previous_status = obj.status
        previous_timebox_date = obj.timebox_date
        obj.status = "archived"
        apply_lifecycle_transition(obj, previous_status, previous_timebox_date, now=now)
        archived.append({"item_type": entry.item_type, "id": entry.id})

    db.commit()
    return {
        "archived": archived,
        "failed": failed,
        "archived_count": len(archived),
        "failed_count": len(failed),
    }
