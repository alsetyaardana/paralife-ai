from __future__ import annotations

import json
import os
from datetime import datetime
from pathlib import Path

from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

from app.database import Base
from app.models import Activity, Project, Task


DATA_PATH = Path(os.environ.get("IMPORT_PREVIEW", "/tmp/notion_ardspace_import_preview.json"))
DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:////app/data/kendali.db")
SECRET_TITLES = {"OpenClaw Exploration", "Project Agentic AI N8N"}


def parse_date(value: str | None):
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return None


def status_for_project(status: str) -> str:
    return "archived" if status == "archived" else "active"


def status_for_work(status: str) -> str:
    if status in {"todo", "doing", "done", "archived"}:
        return status
    return "todo"


def clean_notes(item: dict) -> str:
    if item.get("title") in SECRET_TITLES or item.get("notion", {}).get("sensitive_body_skipped"):
        return ""
    return item.get("notes") or ""


def existing_project(db: Session, name: str) -> Project | None:
    return db.scalar(select(Project).where(Project.module == "ardspace", Project.name == name))


def existing_activity(db: Session, title: str) -> Activity | None:
    return db.scalar(select(Activity).where(Activity.module == "ardspace", Activity.title == title))


def existing_task(db: Session, project_id: int, title: str, timebox_date) -> Task | None:
    return db.scalar(
        select(Task).where(
            Task.project_id == project_id,
            Task.title == title,
            Task.timebox_date == timebox_date,
        )
    )


def ensure_project(db: Session, name: str, source: dict | None = None) -> Project:
    found = existing_project(db, name)
    if found:
        return found
    source = source or {}
    item = Project(
        module="ardspace",
        category_id=None,
        name=name,
        description=clean_notes(source),
        deadline=parse_date(source.get("deadline")),
        status=status_for_project(source.get("status", "active")),
    )
    db.add(item)
    db.flush()
    return item


def main() -> None:
    preview = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    engine = create_engine(DATABASE_URL)
    Base.metadata.create_all(bind=engine)

    created = {"project": 0, "task": 0, "activity": 0}
    skipped = {"project": 0, "task": 0, "activity": 0}

    with Session(engine) as db:
        project_sources = {item["title"]: item for item in preview if item["target_kind"] == "project"}
        parent_titles = sorted({item.get("parent_project_title") for item in preview if item["target_kind"] == "task" and item.get("parent_project_title")})

        for item in preview:
            if item["target_kind"] != "project":
                continue
            if existing_project(db, item["title"]):
                skipped["project"] += 1
                continue
            ensure_project(db, item["title"], item)
            created["project"] += 1

        for title in parent_titles:
            if existing_project(db, title):
                continue
            ensure_project(db, title, project_sources.get(title, {"title": title, "status": "active", "notes": "Imported parent from Notion relation."}))
            created["project"] += 1

        db.flush()

        for item in preview:
            kind = item["target_kind"]
            if kind == "project":
                continue
            if kind == "task":
                parent_title = item.get("parent_project_title") or "Imported Notion"
                project = ensure_project(db, parent_title)
                task_date = parse_date(item.get("timebox_date"))
                if existing_task(db, project.id, item["title"], task_date):
                    skipped["task"] += 1
                    continue
                task = Task(
                    project_id=project.id,
                    title=item["title"],
                    notes=clean_notes(item),
                    quadrant=item.get("quadrant") or "Q2",
                    status=status_for_work(item.get("status", "todo")),
                    progress=int(item.get("progress") or 0),
                    timebox_date=task_date,
                    timebox_start=None,
                    timebox_end=None,
                    estimate_minutes=int(item.get("estimate_minutes") or 0),
                    actual_minutes=int(item.get("actual_minutes") or 0),
                )
                db.add(task)
                created["task"] += 1
            else:
                if existing_activity(db, item["title"]):
                    skipped["activity"] += 1
                    continue
                activity = Activity(
                    module="ardspace",
                    category_id=None,
                    activity_type=item.get("activity_type") or "general_task",
                    title=item["title"],
                    notes=clean_notes(item),
                    outcome="",
                    quadrant=item.get("quadrant") or "Q2",
                    status=status_for_work(item.get("status", "todo")),
                    timebox_date=parse_date(item.get("timebox_date")),
                    timebox_start=None,
                    timebox_end=None,
                    estimate_minutes=int(item.get("estimate_minutes") or 0),
                    actual_minutes=int(item.get("actual_minutes") or 0),
                )
                db.add(activity)
                created["activity"] += 1

        db.commit()

    print(json.dumps({"ok": True, "created": created, "skipped": skipped}, indent=2))


if __name__ == "__main__":
    main()
