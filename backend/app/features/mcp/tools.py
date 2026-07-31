from __future__ import annotations

import secrets
from datetime import timedelta

from fastapi import HTTPException

from ...core.auth import hash_token
from ...core.config import get_settings
from ...core.database import SessionLocal
from ...core.dates import business_today, utcnow
from ...core.helpers import apply_lifecycle_transition, entity_or_404
from ...core.schemas import ActivityIn, NoteIn, ProjectIn, RoutineCompleteIn, RoutineIn, TaskIn, TimeboxPatchIn
from ...models import Activity, AttachmentUploadToken, Note, Project, Routine, Task

from ..ardfinance.router import (
    archive_account as _archive_finance_account_endpoint,
    archive_category as _archive_finance_category_endpoint,
    create_account as _create_finance_account_endpoint,
    create_budget as _create_finance_budget_endpoint,
    create_category as _create_finance_category_endpoint,
    create_transaction as _create_finance_transaction_endpoint,
    delete_budget as _delete_finance_budget_endpoint,
    delete_transaction as _delete_finance_transaction_endpoint,
    get_summary as _get_finance_summary_endpoint,
    list_accounts as _list_finance_accounts_endpoint,
    list_budget_statuses as _list_finance_budget_statuses_endpoint,
    list_budgets as _list_finance_budgets_endpoint,
    list_categories as _list_finance_categories_endpoint,
    list_transactions as _list_finance_transactions_endpoint,
    update_account as _update_finance_account_endpoint,
    update_budget as _update_finance_budget_endpoint,
    update_category as _update_finance_category_endpoint,
    update_transaction as _update_finance_transaction_endpoint,
)
from ..ardfinance.schemas import (
    AccountCreate, AccountUpdate,
    BudgetCreate, BudgetUpdate,
    CategoryCreate, CategoryUpdate,
    TransactionCreate, TransactionUpdate,
)
from ..ardspace.router import (
    complete_routine as _complete_routine_endpoint,
    create_routine as _create_routine_endpoint,
    list_areas_all, list_routines_all,
    uncomplete_routine as _uncomplete_routine_endpoint,
    update_routine as _update_routine_endpoint,
)
from ..command_day.router import command_day, patch_timebox
from ..notes.router import (
    create_note as _create_note_endpoint,
    delete_note as _delete_note_endpoint,
    update_note as _update_note_endpoint,
)
from ..files.router import list_attachments as _list_attachments_endpoint
from ..search.router import search as _search_endpoint
from ..workspace.router import (
    create_activity as _create_activity_endpoint,
    create_project as _create_project_endpoint,
    create_task as _create_task_endpoint,
    delete_activity as _delete_activity_endpoint,
    delete_project as _delete_project_endpoint,
    delete_task as _delete_task_endpoint,
    list_categories as _list_categories_endpoint,
    list_projects as _list_projects_endpoint,
    list_workspace_items as _list_workspace_items_endpoint,
    update_activity as _update_activity_endpoint,
    update_project as _update_project_endpoint,
    update_task as _update_task_endpoint,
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


def list_attachments(entity_type: str, entity_id: int) -> list[dict]:
    """List attachment metadata (name/mime/size/preview & download urls) for a task/activity/project/note/work_asset."""
    with SessionLocal() as db:
        return _list_attachments_endpoint(entity_type=entity_type, entity_id=entity_id, _auth=None, db=db)


def get_entity_link(entity_type: str, entity_id: int) -> dict:
    """Get a direct web-app link for a task/activity/project/note, to view/manage attachments etc. Still requires the user's own login session in their browser."""
    settings = get_settings()
    base = settings.public_base_url.rstrip("/")
    with SessionLocal() as db:
        if entity_type == "task":
            item = db.get(Task, entity_id)
            if not item:
                raise ValueError(f"{entity_type} {entity_id} tidak ditemukan")
            project = db.get(Project, item.project_id)
            module = project.module if project else "workspace"
            url = f"{base}/app/{module}/tasks/{entity_id}"
        elif entity_type == "activity":
            item = db.get(Activity, entity_id)
            if not item:
                raise ValueError(f"{entity_type} {entity_id} tidak ditemukan")
            url = f"{base}/app/{item.module}/activities/{entity_id}"
        elif entity_type == "project":
            item = db.get(Project, entity_id)
            if not item:
                raise ValueError(f"{entity_type} {entity_id} tidak ditemukan")
            url = f"{base}/app/{item.module}/projects/{entity_id}"
        elif entity_type == "note":
            item = db.get(Note, entity_id)
            if not item:
                raise ValueError(f"{entity_type} {entity_id} tidak ditemukan")
            section = "blog" if item.entry_type in ("draft_blog", "public_blog") else "notes"
            url = f"{base}/app/ardnotes/{section}/{entity_id}"
        else:
            raise ValueError(f"entity_type tidak didukung: {entity_type}")
        return {"url": url}


def create_upload_link(entity_type: str, entity_id: int, ttl_minutes: int = 15) -> dict:
    """Mint a presigned, single-use upload link for a task/activity/project/note/work_asset.
    The MCP client can POST a file directly to the returned upload_url as plain HTTP
    multipart (field name "file"), bypassing the MCP JSON-RPC channel for the file bytes.
    ttl_minutes is clamped to 1-60. The link is consumed on the first successful upload."""
    settings = get_settings()
    ttl_minutes = max(1, min(60, ttl_minutes))
    with SessionLocal() as db:
        try:
            entity_or_404(db, entity_type, entity_id)
        except HTTPException as error:
            raise ValueError(error.detail) from error

        raw_token = secrets.token_urlsafe(32)
        expires_at = utcnow() + timedelta(minutes=ttl_minutes)
        link = AttachmentUploadToken(
            token_hash=hash_token(raw_token),
            entity_type=entity_type,
            entity_id=entity_id,
            expires_at=expires_at,
            issued_via="mcp",
        )
        db.add(link)
        db.commit()

        base = settings.public_base_url.rstrip("/")
        return {
            "upload_url": f"{base}/api/attachments/upload/{raw_token}",
            "expires_at": expires_at.isoformat(),
        }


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
    outcome: str | None = None,
) -> dict:
    """Create a task under an existing project."""
    with SessionLocal() as db:
        payload = TaskIn(
            project_id=project_id, title=title, quadrant=quadrant, notes=notes,
            timebox_date=timebox_date, timebox_start=timebox_start, timebox_end=timebox_end,
            estimate_minutes=estimate_minutes, outcome=outcome,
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
    outcome: str | None = None,
) -> dict:
    """Create a one-off activity (meeting/admin/task not tied to a project) in 'workspace' or 'ardspace'."""
    with SessionLocal() as db:
        payload = ActivityIn(
            module=module, category_id=category_id, title=title, quadrant=quadrant, notes=notes,
            timebox_date=timebox_date, timebox_start=timebox_start, timebox_end=timebox_end,
            estimate_minutes=estimate_minutes, outcome=outcome or "",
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


# ── Update / delete tools ────────────────────────────────────────────────────
# Every "update" tool fetches the existing row first, merges only the
# explicitly-provided (non-None) fields onto the existing values, then builds
# the full-body payload schema the wrapped endpoint requires (these endpoints
# take a full ProjectIn/TaskIn/ActivityIn/etc, not a partial patch).


def update_project(
    id: int,
    name: str | None = None,
    description: str | None = None,
    deadline: str | None = None,
    status: str | None = None,
    category_id: int | None = None,
) -> dict:
    """Update a project's fields; unspecified fields keep their current value. Module cannot be changed."""
    with SessionLocal() as db:
        item = db.get(Project, id)
        if not item:
            raise ValueError(f"Project {id} tidak ditemukan")
        payload = ProjectIn(
            module=item.module,
            category_id=category_id if category_id is not None else item.category_id,
            name=name if name is not None else item.name,
            description=description if description is not None else item.description,
            deadline=deadline if deadline is not None else item.deadline,
            status=status if status is not None else item.status,
        )
        return _update_project_endpoint(item_id=id, payload=payload, _auth=None, db=db)


def delete_project(id: int) -> dict:
    """Delete a project and its tasks/attachments."""
    with SessionLocal() as db:
        return _delete_project_endpoint(item_id=id, _auth=None, db=db)


def update_task(
    id: int,
    title: str | None = None,
    notes: str | None = None,
    quadrant: str | None = None,
    status: str | None = None,
    progress: int | None = None,
    deadline: str | None = None,
    estimate_minutes: int | None = None,
    outcome: str | None = None,
) -> dict:
    """Update a task's fields (including outcome); unspecified fields keep their current value."""
    with SessionLocal() as db:
        item = db.get(Task, id)
        if not item:
            raise ValueError(f"Task {id} tidak ditemukan")
        payload = TaskIn(
            module=None,
            project_id=item.project_id,
            activity_type=item.activity_type,
            title=title if title is not None else item.title,
            notes=notes if notes is not None else item.notes,
            outcome=outcome if outcome is not None else item.outcome,
            quadrant=quadrant if quadrant is not None else item.quadrant,
            status=status if status is not None else item.status,
            progress=progress if progress is not None else item.progress,
            deadline=deadline if deadline is not None else item.deadline,
            timebox_date=item.timebox_date,
            timebox_start=item.timebox_start,
            timebox_end=item.timebox_end,
            estimate_minutes=estimate_minutes if estimate_minutes is not None else item.estimate_minutes,
            actual_minutes=item.actual_minutes,
        )
        return _update_task_endpoint(item_id=id, payload=payload, _auth=None, db=db)


def delete_task(id: int) -> dict:
    """Delete a task and its attachments."""
    with SessionLocal() as db:
        return _delete_task_endpoint(item_id=id, _auth=None, db=db)


def update_activity(
    id: int,
    title: str | None = None,
    notes: str | None = None,
    quadrant: str | None = None,
    status: str | None = None,
    deadline: str | None = None,
    estimate_minutes: int | None = None,
    category_id: int | None = None,
    outcome: str | None = None,
) -> dict:
    """Update an activity's fields (including outcome); unspecified fields keep their current value."""
    with SessionLocal() as db:
        item = db.get(Activity, id)
        if not item:
            raise ValueError(f"Activity {id} tidak ditemukan")
        payload = ActivityIn(
            module=item.module,
            category_id=category_id if category_id is not None else item.category_id,
            activity_type=item.activity_type,
            title=title if title is not None else item.title,
            notes=notes if notes is not None else item.notes,
            outcome=outcome if outcome is not None else item.outcome,
            quadrant=quadrant if quadrant is not None else item.quadrant,
            status=status if status is not None else item.status,
            deadline=deadline if deadline is not None else item.deadline,
            timebox_date=item.timebox_date,
            timebox_start=item.timebox_start,
            timebox_end=item.timebox_end,
            estimate_minutes=estimate_minutes if estimate_minutes is not None else item.estimate_minutes,
            actual_minutes=item.actual_minutes,
        )
        return _update_activity_endpoint(item_id=id, payload=payload, _auth=None, db=db)


def delete_activity(id: int) -> dict:
    """Delete an activity and its attachments."""
    with SessionLocal() as db:
        return _delete_activity_endpoint(item_id=id, _auth=None, db=db)


def create_note(
    module: str,
    entry_type: str,
    title: str,
    content: str,
    category_id: int | None = None,
    note_date: str | None = None,
) -> dict:
    """Create a Note or Blog draft (entry_type selects which: diary/journal/insight/technical for Notes, draft_blog/public_blog for Blog)."""
    with SessionLocal() as db:
        payload = NoteIn(
            category_id=category_id,
            entry_type=entry_type,
            title=title,
            content=content,
            note_date=note_date or business_today(),
        )
        return _create_note_endpoint(payload=payload, _auth=None, db=db)


def update_note(
    id: int,
    title: str | None = None,
    content: str | None = None,
    category_id: int | None = None,
    status: str | None = None,
) -> dict:
    """Update a note's title/content/category/status; unspecified fields keep their current value. entry_type cannot be changed here — it is immutable across publish/convert."""
    with SessionLocal() as db:
        item = db.get(Note, id)
        if not item:
            raise ValueError(f"Note {id} tidak ditemukan")
        payload = NoteIn(
            category_id=category_id if category_id is not None else item.category_id,
            entry_type=item.entry_type,
            title=title if title is not None else item.title,
            slug=item.slug,
            content=content if content is not None else item.content,
            keywords=item.keywords,
            status=status if status is not None else item.status,
            visibility=item.visibility,
            note_date=item.note_date,
        )
        return _update_note_endpoint(item_id=id, payload=payload, _auth=None, db=db)


def delete_note(id: int) -> dict:
    """Delete a note or blog entry and its attachments."""
    with SessionLocal() as db:
        return _delete_note_endpoint(item_id=id, _auth=None, db=db)


def create_routine(
    area_id: int,
    module: str,
    title: str,
    cadence: str,
    description: str = "",
    days: str = "",
    estimate_minutes: int = 0,
) -> dict:
    """Create a recurring routine/habit under an area. cadence: 'daily'/'weekly'/'weekday'/'custom' (weekly/custom need days)."""
    with SessionLocal() as db:
        payload = RoutineIn(
            area_id=area_id, module=module, title=title, description=description,
            cadence=cadence, days=days, estimate_minutes=estimate_minutes,
        )
        return _create_routine_endpoint(payload=payload, _auth=None, db=db)


def update_routine(
    id: int,
    title: str | None = None,
    cadence: str | None = None,
    description: str | None = None,
    status: str | None = None,
) -> dict:
    """Update a routine's fields; unspecified fields keep their current value."""
    with SessionLocal() as db:
        item = db.get(Routine, id)
        if not item:
            raise ValueError(f"Routine {id} tidak ditemukan")
        payload = RoutineIn(
            area_id=item.area_id,
            module=item.module,
            title=title if title is not None else item.title,
            description=description if description is not None else item.description,
            cadence=cadence if cadence is not None else item.cadence,
            days=item.days,
            time_window=item.time_window,
            estimate_minutes=item.estimate_minutes,
            checklist=item.checklist,
            status=status if status is not None else item.status,
            sort_order=item.sort_order,
        )
        return _update_routine_endpoint(item_id=id, payload=payload, _auth=None, db=db)


def complete_routine(id: int, done_date: str | None = None, notes: str = "") -> dict:
    """Mark a routine as done for a date (defaults to today)."""
    with SessionLocal() as db:
        payload = RoutineCompleteIn(done_date=done_date or business_today(), notes=notes)
        return _complete_routine_endpoint(item_id=id, payload=payload, _auth=None, db=db)


def uncomplete_routine(id: int, date: str) -> dict:
    """Undo a routine's completion for a given date (YYYY-MM-DD)."""
    with SessionLocal() as db:
        return _uncomplete_routine_endpoint(item_id=id, date=date, _auth=None, db=db)


# ── Ardfinance tools ─────────────────────────────────────────────────────────

_FINANCE_DIRECTIONS = {"income", "expense"}
_FINANCE_PURPOSES = {"personal", "reimbursable", "transfer"}
_FINANCE_STATUSES = {"pending", "settled", "cancelled", "reimbursed"}


def list_finance_accounts() -> list[dict]:
    """List Ardfinance accounts (cash/bank/e-wallet/credit/investment/other) with computed balances."""
    with SessionLocal() as db:
        return _list_finance_accounts_endpoint(db=db, _auth=None)


def list_finance_transactions(
    account_id: int | None = None,
    direction: str | None = None,
    purpose: str | None = None,
    status: str | None = None,
    category_id: int | None = None,
    uncategorized: bool = False,
    date_from: str | None = None,
    date_to: str | None = None,
    page: int = 1,
    page_size: int = 25,
) -> dict:
    """List Ardfinance transactions with optional filters, paginated. Set uncategorized=True to get only
    transactions with no category assigned (this ignores category_id if both are set)."""
    with SessionLocal() as db:
        return _list_finance_transactions_endpoint(
            account_id=account_id, direction=direction, purpose=purpose, status=status,
            category_id=category_id, uncategorized=uncategorized, date_from=date_from, date_to=date_to,
            page=page, page_size=page_size, db=db, _auth=None,
        )


def create_finance_transaction(
    account_id: int,
    direction: str,
    amount: int,
    category_id: int | None = None,
    purpose: str = "personal",
    description: str = "",
    date: str | None = None,
    transfer_to_account_id: int | None = None,
) -> dict:
    """Create an Ardfinance transaction. direction: 'income'/'expense'; purpose: 'personal'/'reimbursable'/'transfer'.
    For a transfer between accounts, set purpose='transfer' and transfer_to_account_id to the destination account —
    this creates the matching linked leg on the other account automatically."""
    if direction not in _FINANCE_DIRECTIONS:
        raise ValueError(f"direction tidak valid, harus salah satu dari: {sorted(_FINANCE_DIRECTIONS)}")
    if purpose not in _FINANCE_PURPOSES:
        raise ValueError(f"purpose tidak valid, harus salah satu dari: {sorted(_FINANCE_PURPOSES)}")
    with SessionLocal() as db:
        payload = TransactionCreate(
            account_id=account_id, category_id=category_id, direction=direction, purpose=purpose,
            amount=amount, description=description, transaction_date=date or business_today(),
            transfer_to_account_id=transfer_to_account_id,
        )
        return _create_finance_transaction_endpoint(payload=payload, db=db, _auth=None)


def delete_finance_transaction(id: int) -> dict:
    """Delete an Ardfinance transaction. If it is one leg of a transfer, the linked leg on the other account is deleted too."""
    with SessionLocal() as db:
        return _delete_finance_transaction_endpoint(tx_id=id, db=db, _auth=None)


def update_finance_transaction(
    id: int,
    amount: int | None = None,
    category_id: int | None = None,
    status: str | None = None,
    description: str | None = None,
    date: str | None = None,
) -> dict:
    """Update an Ardfinance transaction's amount/category/status/description/date. direction, account, and purpose
    cannot be changed after creation — delete and recreate the transaction instead."""
    if status is not None and status not in _FINANCE_STATUSES:
        raise ValueError(f"status tidak valid, harus salah satu dari: {sorted(_FINANCE_STATUSES)}")
    with SessionLocal() as db:
        payload = TransactionUpdate(
            category_id=category_id, status=status, description=description,
            transaction_date=date, amount=amount,
        )
        return _update_finance_transaction_endpoint(tx_id=id, payload=payload, db=db, _auth=None)


def get_finance_summary(month: str | None = None, account_id: int | None = None) -> dict:
    """Get Ardfinance monthly summary (total income/expense/net, outstanding receivables, by-category breakdown). month: YYYY-MM, defaults to current month."""
    with SessionLocal() as db:
        return _get_finance_summary_endpoint(month=month or business_today().strftime("%Y-%m"), account_id=account_id, db=db, _auth=None)


def list_finance_budgets() -> list[dict]:
    """List Ardfinance budgets. Each budget has a monthly_amount and an optional category_id (null = overall budget covering all expense categories)."""
    with SessionLocal() as db:
        return _list_finance_budgets_endpoint(db=db, _auth=None)


def create_finance_budget(monthly_amount: int, category_id: int | None = None) -> dict:
    """Create an Ardfinance monthly budget. category_id=None makes it an overall budget across all expense categories; only one budget is allowed per category (and one overall)."""
    with SessionLocal() as db:
        payload = BudgetCreate(category_id=category_id, monthly_amount=monthly_amount)
        return _create_finance_budget_endpoint(payload=payload, db=db, _auth=None)


def update_finance_budget(id: int, monthly_amount: int) -> dict:
    """Update an Ardfinance budget's monthly amount."""
    with SessionLocal() as db:
        payload = BudgetUpdate(monthly_amount=monthly_amount)
        return _update_finance_budget_endpoint(budget_id=id, payload=payload, db=db, _auth=None)


def delete_finance_budget(id: int) -> dict:
    """Delete an Ardfinance budget."""
    with SessionLocal() as db:
        return _delete_finance_budget_endpoint(budget_id=id, db=db, _auth=None)


def get_finance_budget_status(month: str | None = None) -> list[dict]:
    """Get the status of every Ardfinance budget for a month (YYYY-MM, defaults to current month): amount spent so
    far and remaining budget for every budget (per-category and overall). daily_remaining_allowance (remaining /
    days left in the month) is only populated on the overall budget (category_id null) — the number to use for a
    'you have X left per day' alert; it's null on per-category budgets since category spend isn't evenly spread
    across days. Intended for automations that need to pull current budget/burn-rate state."""
    with SessionLocal() as db:
        return _list_finance_budget_statuses_endpoint(month=month, db=db, _auth=None)


def list_finance_categories(direction: str | None = None) -> list[dict]:
    """List Ardfinance categories, optionally filtered by direction ('income'/'expense'/'both')."""
    with SessionLocal() as db:
        return _list_finance_categories_endpoint(direction=direction, db=db, _auth=None)


def create_finance_category(name: str, direction: str = "both", color: str = "#565b89") -> dict:
    """Create an Ardfinance category. direction: 'income'/'expense'/'both'."""
    with SessionLocal() as db:
        payload = CategoryCreate(name=name, direction=direction, color=color)
        return _create_finance_category_endpoint(payload=payload, db=db, _auth=None)


def update_finance_category(
    id: int,
    name: str | None = None,
    direction: str | None = None,
    color: str | None = None,
    is_active: bool | None = None,
) -> dict:
    """Update an Ardfinance category's name/direction/color/active state."""
    with SessionLocal() as db:
        payload = CategoryUpdate(name=name, direction=direction, color=color, is_active=is_active)
        return _update_finance_category_endpoint(cat_id=id, payload=payload, db=db, _auth=None)


def delete_finance_category(id: int) -> dict:
    """Archive (soft-delete) an Ardfinance category — it stops appearing as an option for new transactions but existing transactions keep their category."""
    with SessionLocal() as db:
        return _archive_finance_category_endpoint(cat_id=id, db=db, _auth=None)


def create_finance_account(
    name: str,
    account_type: str = "bank",
    initial_balance: int = 0,
    currency: str = "IDR",
    color: str = "#565b89",
) -> dict:
    """Create an Ardfinance account. account_type: 'cash'/'bank'/'e-wallet'/'credit'/'investment'/'other'."""
    with SessionLocal() as db:
        payload = AccountCreate(
            name=name, account_type=account_type, currency=currency,
            initial_balance=initial_balance, color=color,
        )
        return _create_finance_account_endpoint(payload=payload, db=db, _auth=None)


def update_finance_account(
    id: int,
    name: str | None = None,
    account_type: str | None = None,
    currency: str | None = None,
    initial_balance: int | None = None,
    color: str | None = None,
    is_active: bool | None = None,
) -> dict:
    """Update an Ardfinance account's name/type/currency/initial balance/color/active state."""
    with SessionLocal() as db:
        payload = AccountUpdate(
            name=name, account_type=account_type, currency=currency,
            initial_balance=initial_balance, color=color, is_active=is_active,
        )
        return _update_finance_account_endpoint(account_id=id, payload=payload, db=db, _auth=None)


def delete_finance_account(id: int) -> dict:
    """Archive (soft-delete) an Ardfinance account — it stops appearing as an option for new transactions but its history is preserved."""
    with SessionLocal() as db:
        return _archive_finance_account_endpoint(account_id=id, db=db, _auth=None)


# ── Registration + discovery ────────────────────────────────────────────────
# MCP_TOOL_FUNCTIONS is the single authoritative list of every tool this
# module exposes — server.py's registration loop and list_mcp_tools() (used
# by the Settings "Kelola MCP Tools" popup) both derive from it, so a tool
# added/removed here only needs to happen in one place.
MCP_TOOL_FUNCTIONS = (
    list_projects,
    list_categories,
    list_tasks_and_activities,
    get_command_day,
    list_areas,
    list_routines,
    search_paralife,
    list_attachments,
    get_entity_link,
    create_upload_link,
    create_project,
    create_task,
    create_activity,
    update_status,
    update_timebox,
    update_project,
    delete_project,
    update_task,
    delete_task,
    update_activity,
    delete_activity,
    create_note,
    update_note,
    delete_note,
    create_routine,
    update_routine,
    complete_routine,
    uncomplete_routine,
    list_finance_accounts,
    create_finance_account,
    update_finance_account,
    delete_finance_account,
    list_finance_categories,
    create_finance_category,
    update_finance_category,
    delete_finance_category,
    list_finance_transactions,
    create_finance_transaction,
    update_finance_transaction,
    delete_finance_transaction,
    get_finance_summary,
    list_finance_budgets,
    create_finance_budget,
    update_finance_budget,
    delete_finance_budget,
    get_finance_budget_status,
)


def list_mcp_tools() -> list[dict]:
    """Enumerate every known MCP tool with its function name and short
    description (first line of its docstring), for display in the Settings
    "Kelola MCP Tools" popup. Does not reflect current enable/disable state —
    callers combine this with AISettings.disabled_mcp_tools."""
    result = []
    for fn in MCP_TOOL_FUNCTIONS:
        doc = (fn.__doc__ or "").strip().splitlines()
        result.append({"name": fn.__name__, "description": doc[0].strip() if doc else ""})
    return result
