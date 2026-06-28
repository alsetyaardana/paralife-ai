import json
import shutil
import sqlite3
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask

from ...core.auth import AuthContext, get_auth_context
from ...core.config import get_settings
from ...core.database import get_db
from ...core.dates import business_today
from ...core.serializers import (
    attachment_json, serialize_activity, serialize_area, serialize_category,
    serialize_note, serialize_note_category, serialize_playbook, serialize_project,
    serialize_routine, serialize_tool, serialize_work_asset
)
from ...models import (
    Activity, Area, Attachment, Category, Note, NoteCategory, Playbook, Project,
    Routine, ToolShortcut, WorkAsset
)

settings = get_settings()
router = APIRouter(tags=["backup"])

@router.get("/api/backup/json")
def backup_json(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    payload = {
        "exported_at": datetime.now(timezone.utc).replace(tzinfo=None).isoformat(),
        "categories": [serialize_category(item) for item in db.scalars(select(Category)).all()],
        "projects": [serialize_project(item) for item in db.scalars(select(Project)).unique().all()],
        "activities": [serialize_activity(item) for item in db.scalars(select(Activity)).all()],
        "areas": [serialize_area(item) for item in db.scalars(select(Area)).all()],
        "playbooks": [serialize_playbook(item) for item in db.scalars(select(Playbook)).all()],
        "routines": [serialize_routine(item) for item in db.scalars(select(Routine)).all()],
        "note_categories": [serialize_note_category(item) for item in db.scalars(select(NoteCategory)).all()],
        "notes": [serialize_note(item) for item in db.scalars(select(Note)).all()],
        "attachments": [attachment_json(item) for item in db.scalars(select(Attachment)).all()],
        "work_assets": [serialize_work_asset(item) for item in db.scalars(select(WorkAsset)).all()],
        "tools": [serialize_tool(item) for item in db.scalars(select(ToolShortcut)).all()],
    }
    handle = tempfile.NamedTemporaryFile(prefix="paralife-ai-export-", suffix=".json", delete=False)
    path = Path(handle.name)
    handle.write(json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8"))
    handle.close()
    return FileResponse(path, filename=f"paralife-ai-export-{business_today().isoformat()}.json", background=BackgroundTask(path.unlink, missing_ok=True))


@router.get("/api/backup/full")
def backup_full(_auth: AuthContext = Depends(get_auth_context)):
    temp_dir = Path(tempfile.mkdtemp(prefix="paralife-ai-backup-"))
    db_copy = temp_dir / "paralife-ai.sqlite3"
    with sqlite3.connect(settings.database_path) as source, sqlite3.connect(db_copy) as destination:
        source.backup(destination)
    manifest = {
        "created_at": datetime.now(timezone.utc).replace(tzinfo=None).isoformat(),
        "database": "paralife-ai.sqlite3",
        "uploads": "uploads/",
    }
    (temp_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    upload_source = Path(settings.upload_dir)
    if upload_source.exists():
        shutil.copytree(upload_source, temp_dir / "uploads", dirs_exist_ok=True)
    zip_path = Path(tempfile.mkstemp(prefix="paralife-ai-full-", suffix=".zip")[1])
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in temp_dir.rglob("*"):
            if file.is_file():
                archive.write(file, file.relative_to(temp_dir))
    shutil.rmtree(temp_dir, ignore_errors=True)
    return FileResponse(
        zip_path,
        filename=f"paralife-ai-full-{business_today().isoformat()}.zip",
        background=BackgroundTask(zip_path.unlink, missing_ok=True),
    )
