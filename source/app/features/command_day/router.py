from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...core.api import api_error
from ...core.auth import AuthContext, get_auth_context, require_csrf
from ...core.database import get_db
from ...core.dates import business_today, parse_business_date
from ...core.schemas import TimeboxPatchIn
from ...core.serializers import (
    serialize_activity,
    serialize_project,
    serialize_routine,
    serialize_routine_log,
    serialize_task,
)
from ...models import Activity, Project, Routine, RoutineLog, Task

router = APIRouter(tags=["command-day"])


def parse_date_or_400(value: str | None) -> date:
    try:
        return parse_business_date(value)
    except ValueError as error:
        raise api_error("invalid_date", str(error), 400) from error


def task_item(item: Task) -> dict:
    data = serialize_task(item)
    data["project_name"] = item.project.name if item.project else ""
    data["module"] = item.project.module if item.project else "workspace"
    data["entity_type"] = "task"
    return data


def activity_item(item: Activity) -> dict:
    data = serialize_activity(item)
    data["entity_type"] = "activity"
    return data


def scheduled_items(db: Session, target_date: date) -> list[dict]:
    tasks = db.scalars(
        select(Task)
        .join(Task.project)
        .where(Task.timebox_date == target_date, Task.status.notin_(["done", "archived"]))
        .order_by(Task.timebox_start, Task.sort_order, Task.id)
    ).all()
    activities = db.scalars(
        select(Activity)
        .where(Activity.timebox_date == target_date, Activity.status.notin_(["done", "archived"]))
        .order_by(Activity.timebox_start, Activity.id)
    ).all()
    items = [task_item(item) for item in tasks] + [activity_item(item) for item in activities]
    return sorted(items, key=lambda item: (item.get("timebox_start") or "99:99", item["entity_type"], item["id"]))


def overdue_items(db: Session, target_date: date) -> list[dict]:
    tasks = db.scalars(
        select(Task)
        .join(Task.project)
        .where(Task.timebox_date < target_date, Task.status.notin_(["done", "archived"]))
        .order_by(Task.timebox_date, Task.timebox_start, Task.sort_order, Task.id)
    ).all()
    activities = db.scalars(
        select(Activity)
        .where(Activity.timebox_date < target_date, Activity.status.notin_(["done", "archived"]))
        .order_by(Activity.timebox_date, Activity.timebox_start, Activity.id)
    ).all()
    items = [task_item(item) for item in tasks] + [activity_item(item) for item in activities]
    return sorted(
        items,
        key=lambda item: (item.get("timebox_date") or "", item.get("timebox_start") or "99:99", item["entity_type"], item["id"]),
    )


def active_routines(db: Session) -> list[dict]:
    routines = db.scalars(
        select(Routine)
        .where(Routine.status == "active")
        .order_by(Routine.sort_order, Routine.id)
    ).all()
    return [serialize_routine(item) for item in routines]


def routine_logs_for_date(db: Session, target_date: date) -> list[dict]:
    logs = db.scalars(
        select(RoutineLog)
        .where(RoutineLog.done_date == target_date)
        .order_by(RoutineLog.id)
    ).all()
    return [serialize_routine_log(item) for item in logs]


@router.get("/api/command-day")
def command_day(
    date: str | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    target_date = parse_date_or_400(date)
    return {
        "date": target_date.isoformat(),
        "today": business_today().isoformat(),
        "timeboxes": scheduled_items(db, target_date),
        "overdue": overdue_items(db, target_date),
        "routines": active_routines(db),
        "routine_logs": routine_logs_for_date(db, target_date),
    }


@router.get("/api/workspace/projects")
def workspace_projects(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    projects = db.scalars(
        select(Project)
        .where(Project.module == "workspace")
        .order_by(Project.sort_order, Project.id)
    ).unique().all()
    return {"projects": [serialize_project(item) for item in projects]}


@router.get("/api/workspace/tasks")
def workspace_tasks(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    tasks = db.scalars(
        select(Task)
        .join(Task.project)
        .where(Project.module == "workspace")
        .order_by(Task.sort_order, Task.id)
    ).all()
    return {"tasks": [task_item(item) for item in tasks]}


@router.get("/api/workspace/activities")
def workspace_activities(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    activities = db.scalars(
        select(Activity)
        .where(Activity.module == "workspace")
        .order_by(Activity.timebox_date, Activity.timebox_start, Activity.id)
    ).all()
    return {"activities": [activity_item(item) for item in activities]}


@router.get("/api/ardspace/routines")
def ardspace_routines(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    routines = db.scalars(
        select(Routine)
        .where(Routine.module == "ardspace")
        .order_by(Routine.sort_order, Routine.id)
    ).all()
    return {"routines": [serialize_routine(item) for item in routines]}


@router.get("/api/timeboxes")
def timeboxes(
    date: str | None = Query(default=None),
    _auth: AuthContext = Depends(get_auth_context),
    db: Session = Depends(get_db),
):
    target_date = parse_date_or_400(date)
    return {"date": target_date.isoformat(), "items": scheduled_items(db, target_date)}


@router.patch("/api/timeboxes/{entity_type}/{item_id}")
def patch_timebox(
    entity_type: str,
    item_id: int,
    payload: TimeboxPatchIn,
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    if entity_type == "task":
        item = db.get(Task, item_id)
    elif entity_type == "activity":
        item = db.get(Activity, item_id)
    else:
        raise api_error("invalid_entity_type", "entity_type harus task atau activity", 400)
    if not item:
        raise HTTPException(404, "Item tidak ditemukan")
    item.timebox_date = payload.timebox_date
    item.timebox_start = payload.timebox_start
    item.timebox_end = payload.timebox_end
    db.commit()
    return {"ok": True}
