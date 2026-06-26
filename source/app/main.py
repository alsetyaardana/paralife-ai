from __future__ import annotations

import json
import re
import shutil
import sqlite3
import tempfile
import zipfile
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile, status
from pydantic import ValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from markdown_it import MarkdownIt
from markupsafe import Markup
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from starlette.background import BackgroundTask
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .attachments import is_previewable, store_upload
from .auth import (
    AuthContext,
    client_ip,
    create_session,
    destroy_session,
    get_auth_context,
    login_is_rate_limited,
    record_login_attempt,
    require_csrf,
    verify_password,
)
from .config import get_settings
from .crypto import decrypt_text, encrypt_text
from .database import Base, SessionLocal, engine, get_db
from .models import (
    AISettings,
    Activity,
    Area,
    Attachment,
    AuthSession,
    Category,
    Note,
    NoteCategory,
    Playbook,
    Project,
    Routine,
    RoutineLog,
    Task,
    ToolShortcut,
    User,
    WorkAsset,
)
from .schemas import (
    AICaptureIn,
    AIApplyIn,
    AIApplyPlanIn,
    AIPlanIn,
    AISettingsIn,
    ActivityIn,
    AreaIn,
    CategoryIn,
    NoteCategoryIn,
    NoteIn,
    PlaybookIn,
    ProjectIn,
    RoutineCompleteIn,
    RoutineIn,
    TaskIn,
    ToolShortcutIn,
    WorkAssetIn,
)

settings = get_settings()
BASE_DIR = Path(__file__).resolve().parent
md = MarkdownIt("commonmark", {"html": False, "linkify": True, "typographer": True, "breaks": True})


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_lightweight_migrations()
    with SessionLocal() as db:
        if db.scalar(select(func.count(Category.id))) == 0:
            for index, name in enumerate(
                ["Customer", "Principal", "Product Knowledge", "Internal", "Training", "Event", "Administration"]
            ):
                db.add(Category(module="workspace", name=name, sort_order=index))
        if db.scalar(select(func.count(NoteCategory.id))) == 0:
            for name in ["Diary", "Insight & Journal", "Technical", "Public Blog"]:
                db.add(NoteCategory(name=name))
        if db.get(AISettings, 1) is None:
            db.add(AISettings(id=1))
        db.commit()
    yield


app = FastAPI(title=settings.app_name, lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_hosts)
app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")
templates = Jinja2Templates(directory=BASE_DIR / "templates")


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(self), geolocation=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; img-src 'self' data: blob:; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' data: https://fonts.gstatic.com; "
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://static.cloudflareinsights.com; "
        "frame-src 'self'; connect-src 'self' https://cloudflareinsights.com"
    )
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    if exc.status_code == 401 and not request.url.path.startswith("/api/") and request.url.path not in {"/login"}:
        return RedirectResponse("/login", status_code=303)
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)


def dt(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def d(value: date | None) -> str | None:
    return value.isoformat() if value else None


def serialize_category(item: Category) -> dict:
    return {"id": item.id, "module": item.module, "name": item.name, "color": item.color, "sort_order": item.sort_order}


def serialize_task(item: Task) -> dict:
    return {
        "id": item.id,
        "project_id": item.project_id,
        "activity_type": item.activity_type,
        "title": item.title,
        "notes": item.notes,
        "quadrant": item.quadrant,
        "status": item.status,
        "progress": item.progress,
        "timebox_date": d(item.timebox_date),
        "timebox_start": item.timebox_start,
        "timebox_end": item.timebox_end,
        "estimate_minutes": item.estimate_minutes,
        "actual_minutes": item.actual_minutes,
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_project(item: Project) -> dict:
    return {
        "id": item.id,
        "module": item.module,
        "category_id": item.category_id,
        "name": item.name,
        "description": item.description,
        "deadline": d(item.deadline),
        "status": item.status,
        "sort_order": item.sort_order,
        "tasks": [serialize_task(task) for task in item.tasks],
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_activity(item: Activity) -> dict:
    return {
        "id": item.id,
        "module": item.module,
        "category_id": item.category_id,
        "activity_type": item.activity_type,
        "title": item.title,
        "notes": item.notes,
        "outcome": item.outcome,
        "quadrant": item.quadrant,
        "status": item.status,
        "timebox_date": d(item.timebox_date),
        "timebox_start": item.timebox_start,
        "timebox_end": item.timebox_end,
        "estimate_minutes": item.estimate_minutes,
        "actual_minutes": item.actual_minutes,
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_area(item: Area) -> dict:
    return {
        "id": item.id,
        "module": item.module,
        "name": item.name,
        "purpose": item.purpose,
        "color": item.color,
        "status": item.status,
        "sort_order": item.sort_order,
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_routine(item: Routine) -> dict:
    return {
        "id": item.id,
        "area_id": item.area_id,
        "module": item.module,
        "title": item.title,
        "description": item.description,
        "cadence": item.cadence,
        "days": item.days,
        "time_window": item.time_window,
        "estimate_minutes": item.estimate_minutes,
        "checklist": item.checklist,
        "status": item.status,
        "last_done_date": d(item.last_done_date),
        "sort_order": item.sort_order,
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_playbook(item: Playbook) -> dict:
    return {
        "id": item.id,
        "area_id": item.area_id,
        "module": item.module,
        "title": item.title,
        "purpose": item.purpose,
        "trigger_context": item.trigger_context,
        "checklist": item.checklist,
        "expected_output": item.expected_output,
        "default_task_pattern": item.default_task_pattern,
        "status": item.status,
        "version": item.version,
        "change_note": item.change_note,
        "sort_order": item.sort_order,
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_routine_log(item: RoutineLog) -> dict:
    return {
        "id": item.id,
        "routine_id": item.routine_id,
        "done_date": d(item.done_date),
        "notes": item.notes,
        "created_at": dt(item.created_at),
    }


def serialize_note_category(item: NoteCategory) -> dict:
    return {"id": item.id, "name": item.name, "color": item.color}


def serialize_note(item: Note) -> dict:
    return {
        "id": item.id,
        "category_id": item.category_id,
        "entry_type": item.entry_type,
        "title": item.title,
        "slug": item.slug,
        "content": item.content,
        "keywords": item.keywords,
        "status": item.status,
        "visibility": item.visibility,
        "note_date": d(item.note_date),
        "published_at": dt(item.published_at),
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def attachment_json(item: Attachment) -> dict:
    return {
        "id": item.id,
        "entity_type": item.entity_type,
        "entity_id": item.entity_id,
        "original_name": item.original_name,
        "mime_type": item.mime_type,
        "file_size": item.file_size,
        "previewable": is_previewable(item.mime_type),
        "preview_url": f"/api/attachments/{item.id}/preview",
        "download_url": f"/api/attachments/{item.id}/download",
        "public_url": f"/media/{item.id}",
        "created_at": dt(item.created_at),
    }


def serialize_work_asset(item: WorkAsset) -> dict:
    return {
        "id": item.id,
        "title": item.title,
        "asset_type": item.asset_type,
        "category": item.category,
        "tags": item.tags,
        "description": item.description,
        "related_module": item.related_module,
        "related_project_id": item.related_project_id,
        "status": item.status,
        "original_name": item.original_name,
        "mime_type": item.mime_type,
        "file_size": item.file_size,
        "previewable": is_previewable(item.mime_type),
        "preview_url": f"/api/work-assets/{item.id}/preview",
        "download_url": f"/api/work-assets/{item.id}/download",
        "created_at": dt(item.created_at),
        "updated_at": dt(item.updated_at),
    }


def serialize_tool(item: ToolShortcut) -> dict:
    return {"id": item.id, "title": item.title, "icon": item.icon, "url": item.url, "sort_order": item.sort_order}


def current_auth_or_none(request: Request, db: Session) -> AuthContext | None:
    try:
        return get_auth_context(request, db)
    except HTTPException:
        return None


def slugify(value: str) -> str:
    import re

    value = value.strip().lower()
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value or f"note-{int(datetime.now(timezone.utc).timestamp())}"


def unique_slug(db: Session, proposed: str, ignore_id: int | None = None) -> str:
    base = slugify(proposed)
    candidate = base
    counter = 2
    while True:
        query = select(Note).where(Note.slug == candidate)
        if ignore_id:
            query = query.where(Note.id != ignore_id)
        if db.scalar(query) is None:
            return candidate
        candidate = f"{base}-{counter}"
        counter += 1


def validate_module(value: str) -> None:
    if value not in {"workspace", "ardspace"}:
        raise HTTPException(400, "Module tidak valid")


def ensure_category(db: Session, module: str, category_id: int | None) -> None:
    if module == "ardspace":
        return
    if category_id is None:
        raise HTTPException(400, "Workspace memerlukan kategori")
    category = db.get(Category, category_id)
    if not category or category.module != module:
        raise HTTPException(400, "Kategori tidak valid")


def entity_or_404(db: Session, entity_type: str, entity_id: int):
    # Bug #9 fix: tambahkan work_asset ke mapping
    mapping = {"project": Project, "task": Task, "activity": Activity, "note": Note, "work_asset": WorkAsset}
    model = mapping.get(entity_type)
    if model is None:
        raise HTTPException(400, "Entity type tidak valid")
    item = db.get(model, entity_id)
    if item is None:
        raise HTTPException(404, "Entity tidak ditemukan")
    return item


def attachment_path(item: Attachment) -> Path:
    root = Path(settings.upload_dir).resolve()
    path = (root / item.relative_path).resolve()
    try:
        path.relative_to(root)
    except ValueError as error:
        raise HTTPException(400, "Path attachment tidak valid") from error
    if not path.is_file():
        raise HTTPException(404, "File tidak ditemukan")
    return path


def work_asset_path(item: WorkAsset) -> Path:
    root = Path(settings.upload_dir).resolve()
    path = (root / item.relative_path).resolve()
    try:
        path.relative_to(root)
    except ValueError as error:
        raise HTTPException(400, "Path asset tidak valid") from error
    if not path.is_file():
        raise HTTPException(404, "File asset tidak ditemukan")
    return path



def delete_entity_attachments(db: Session, entity_type: str, entity_id: int) -> None:
    items = db.scalars(
        select(Attachment).where(
            Attachment.entity_type == entity_type,
            Attachment.entity_id == entity_id,
        )
    ).all()
    for attachment in items:
        try:
            attachment_path(attachment).unlink(missing_ok=True)
        except HTTPException:
            pass
        db.delete(attachment)

def note_image_display_name(db: Session, entity_type: str, entity_id: int, mime_type: str, original_name: str) -> str:
    if entity_type != "note" or not mime_type.startswith("image/"):
        return original_name
    ext = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
        "image/gif": ".gif",
    }.get(mime_type, Path(original_name).suffix.lower() or ".png")
    numbers = []
    existing = db.scalars(
        select(Attachment.original_name)
        .where(Attachment.entity_type == "note", Attachment.entity_id == entity_id, Attachment.mime_type.like("image/%"))
    ).all()
    for name in existing:
        stem = Path(name).stem
        if stem.isdigit():
            numbers.append(int(stem))
    return f"{(max(numbers) if numbers else 0) + 1}{ext}"

def ai_settings_row(db: Session) -> AISettings:
    row = db.get(AISettings, 1)
    if row is None:
        row = AISettings(id=1)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def validate_webhook_url(url: str) -> None:
    if not url:
        return
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(400, "Webhook URL tidak valid")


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
            "activity_type": "VARCHAR(40) NOT NULL DEFAULT 'unknown_task'"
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


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/login", response_class=HTMLResponse)
def login_page(request: Request, db: Session = Depends(get_db)):
    if current_auth_or_none(request, db):
        return RedirectResponse("/", status_code=303)
    return templates.TemplateResponse(request, "login.html", {"app_name": settings.app_name, "error": None})


@app.post("/login", response_class=HTMLResponse)
def login_submit(
    request: Request,
    username: str = Form(...),
    password: str = Form(...),
    db: Session = Depends(get_db),
):
    ip = client_ip(request)
    if login_is_rate_limited(db, ip):
        return templates.TemplateResponse(
            request,
            "login.html",
            {"app_name": settings.app_name, "error": "Terlalu banyak percobaan. Coba lagi nanti."},
            status_code=429,
        )
    user = db.scalar(select(User).where(User.username == username))
    ok = bool(user and user.is_active and verify_password(password, user.password_hash))
    record_login_attempt(db, ip, ok)
    if not ok:
        return templates.TemplateResponse(
            request,
            "login.html",
            {"app_name": settings.app_name, "error": "Username atau password salah."},
            status_code=401,
        )
    token, _session = create_session(db, user, request)
    response = RedirectResponse("/", status_code=303)
    response.set_cookie(
        settings.cookie_name,
        token,
        max_age=settings.session_days * 86400,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )
    return response


@app.post("/logout")
def logout(request: Request, db: Session = Depends(get_db)):
    destroy_session(db, request.cookies.get(settings.cookie_name))
    response = RedirectResponse("/login", status_code=303)
    response.delete_cookie(settings.cookie_name, path="/")
    return response


@app.get("/", response_class=HTMLResponse)
def dashboard(request: Request, db: Session = Depends(get_db)):
    auth = current_auth_or_none(request, db)
    if not auth:
        return RedirectResponse("/login", status_code=303)
    return templates.TemplateResponse(
        request,
        "dashboard.html",
        {"app_name": settings.app_name, "username": auth.user.username},
    )


@app.get("/api/bootstrap")
def bootstrap(auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    categories = db.scalars(select(Category).order_by(Category.sort_order, Category.id)).all()
    projects = db.scalars(select(Project).order_by(Project.sort_order, Project.id)).unique().all()
    activities = db.scalars(select(Activity).order_by(Activity.id.desc())).all()
    areas = db.scalars(select(Area).order_by(Area.sort_order, Area.id)).all()
    routines = db.scalars(select(Routine).order_by(Routine.sort_order, Routine.id)).all()
    playbooks = db.scalars(select(Playbook).order_by(Playbook.sort_order, Playbook.id)).all()
    routine_logs = db.scalars(
        select(RoutineLog)
        .where(RoutineLog.done_date >= date.today() - timedelta(days=45))
        .order_by(RoutineLog.done_date.desc(), RoutineLog.id.desc())
    ).all()
    note_categories = db.scalars(select(NoteCategory).order_by(NoteCategory.name)).all()
    notes = db.scalars(select(Note).order_by(Note.note_date.desc(), Note.id.desc())).all()
    work_assets = db.scalars(select(WorkAsset).order_by(WorkAsset.updated_at.desc(), WorkAsset.id.desc())).all()
    tools = db.scalars(select(ToolShortcut).order_by(ToolShortcut.sort_order, ToolShortcut.id)).all()
    ai = ai_settings_row(db)
    return {
        "csrf_token": auth.session.csrf_token,
        "user": {"id": auth.user.id, "username": auth.user.username},
        "categories": [serialize_category(item) for item in categories],
        "projects": [serialize_project(item) for item in projects],
        "activities": [serialize_activity(item) for item in activities],
        "areas": [serialize_area(item) for item in areas],
        "routines": [serialize_routine(item) for item in routines],
        "playbooks": [serialize_playbook(item) for item in playbooks],
        "routine_logs": [serialize_routine_log(item) for item in routine_logs],
        "note_categories": [serialize_note_category(item) for item in note_categories],
        "notes": [serialize_note(item) for item in notes],
        "work_assets": [serialize_work_asset(item) for item in work_assets],
        "tools": [serialize_tool(item) for item in tools],
        "ai": {
            "capture_webhook_url": ai.capture_webhook_url,
            "plan_webhook_url": ai.plan_webhook_url,
            "publish_content_webhook_url": ai.publish_content_webhook_url,
            "publish_image_webhook_url": ai.publish_image_webhook_url,
            "token_configured": bool(ai.encrypted_bearer_token),
            "deepseek_configured": bool(ai.encrypted_deepseek_key or settings.deepseek_api_key),
            "ai_capture_mode": ai.ai_capture_mode,
            "deepseek_model": settings.deepseek_model,
            "calendar_enabled": ai.calendar_enabled,
        },
        "settings": {"timezone": settings.timezone, "max_upload_bytes": settings.max_upload_bytes},
    }


@app.post("/api/categories")
def create_category(payload: CategoryIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    if payload.module != "workspace":
        raise HTTPException(400, "Kategori hanya dipakai di Workspace")
    item = Category(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_category(item)


@app.put("/api/categories/{item_id}")
def update_category(item_id: int, payload: CategoryIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Category, item_id)
    if not item:
        raise HTTPException(404, "Kategori tidak ditemukan")
    item.name, item.color = payload.name, payload.color
    db.commit()
    return serialize_category(item)


@app.delete("/api/categories/{item_id}")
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


@app.post("/api/projects")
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


@app.put("/api/projects/{item_id}")
def update_project(item_id: int, payload: ProjectIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Project, item_id)
    if not item:
        raise HTTPException(404, "Project tidak ditemukan")
    validate_module(payload.module)
    ensure_category(db, payload.module, payload.category_id)
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    if payload.module == "ardspace":
        item.category_id = None
    db.commit()
    return serialize_project(item)


@app.delete("/api/projects/{item_id}")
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


@app.post("/api/tasks")
def create_task(payload: TaskIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    if not db.get(Project, payload.project_id):
        raise HTTPException(404, "Project tidak ditemukan")
    data = payload.model_dump()
    if data["status"] == "done":
        data["progress"] = 100
    item = Task(**data)
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_task(item)


@app.put("/api/tasks/{item_id}")
def update_task(item_id: int, payload: TaskIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Task, item_id)
    if not item:
        raise HTTPException(404, "Task tidak ditemukan")
    data = payload.model_dump()
    if data["status"] == "done":
        data["progress"] = 100
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    return serialize_task(item)


@app.delete("/api/tasks/{item_id}")
def delete_task(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Task, item_id)
    if not item:
        raise HTTPException(404, "Task tidak ditemukan")
    delete_entity_attachments(db, "task", item_id)
    db.delete(item)
    db.commit()
    return {"ok": True}


@app.post("/api/activities")
def create_activity(payload: ActivityIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    ensure_category(db, payload.module, payload.category_id)
    data = payload.model_dump()
    if payload.module == "ardspace":
        data["category_id"] = None
    item = Activity(**data)
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_activity(item)


@app.put("/api/activities/{item_id}")
def update_activity(item_id: int, payload: ActivityIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Activity, item_id)
    if not item:
        raise HTTPException(404, "Activity tidak ditemukan")
    validate_module(payload.module)
    ensure_category(db, payload.module, payload.category_id)
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    if payload.module == "ardspace":
        item.category_id = None
    db.commit()
    return serialize_activity(item)



@app.get("/api/tasks/{item_id}/preview")
def preview_task(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Task, item_id)
    if not item:
        raise HTTPException(404, "Task tidak ditemukan")
    return {
        "id": item.id,
        "title": item.title,
        "notes_html": md.render(item.notes or ""),
    }

@app.get("/api/activities/{item_id}/preview")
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


@app.delete("/api/activities/{item_id}")
def delete_activity(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Activity, item_id)
    if not item:
        raise HTTPException(404, "Activity tidak ditemukan")
    delete_entity_attachments(db, "activity", item_id)
    db.delete(item)
    db.commit()
    return {"ok": True}


@app.get("/api/notes/{item_id}/preview")
def preview_note(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Note, item_id)
    if not item:
        raise HTTPException(404, "Note tidak ditemukan")
    return {
        "id": item.id,
        "title": item.title,
        "content_html": md.render(item.content or ""),
    }


@app.post("/api/areas")
def create_area(payload: AreaIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    if payload.status not in {"active", "paused", "archived"}:
        raise HTTPException(400, "Status area tidak valid")
    item = Area(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_area(item)


@app.put("/api/areas/{item_id}")
def update_area(item_id: int, payload: AreaIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Area, item_id)
    if not item:
        raise HTTPException(404, "Area tidak ditemukan")
    validate_module(payload.module)
    if payload.status not in {"active", "paused", "archived"}:
        raise HTTPException(400, "Status area tidak valid")
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    db.commit()
    return serialize_area(item)


@app.delete("/api/areas/{item_id}")
def delete_area(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Area, item_id)
    if not item:
        raise HTTPException(404, "Area tidak ditemukan")
    db.delete(item)
    db.commit()
    return {"ok": True}


def ensure_routine_area(db: Session, module: str, area_id: int | None) -> None:
    if area_id is None:
        return
    area = db.get(Area, area_id)
    if not area or area.module != module:
        raise HTTPException(400, "Area tidak valid")


def ensure_playbook_payload(payload: PlaybookIn, db: Session) -> None:
    if payload.module != "workspace":
        raise HTTPException(400, "Playbook v1 hanya mendukung Workspace")
    if payload.status not in {"active", "paused", "archived"}:
        raise HTTPException(400, "Status playbook tidak valid")
    if payload.area_id is not None:
        area = db.get(Area, payload.area_id)
        if not area or area.module != "workspace":
            raise HTTPException(400, "Area playbook harus Workspace")


@app.post("/api/playbooks")
def create_playbook(payload: PlaybookIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    ensure_playbook_payload(payload, db)
    data = payload.model_dump()
    data["module"] = "workspace"
    data["version"] = 1
    item = Playbook(**data)
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_playbook(item)


@app.put("/api/playbooks/{item_id}")
def update_playbook(item_id: int, payload: PlaybookIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Playbook, item_id)
    if not item:
        raise HTTPException(404, "Playbook tidak ditemukan")
    ensure_playbook_payload(payload, db)
    data = payload.model_dump()
    data["module"] = "workspace"
    for key, value in data.items():
        setattr(item, key, value)
    item.version = int(item.version or 1) + 1
    db.commit()
    return serialize_playbook(item)


@app.delete("/api/playbooks/{item_id}")
def delete_playbook(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Playbook, item_id)
    if not item:
        raise HTTPException(404, "Playbook tidak ditemukan")
    db.delete(item)
    db.commit()
    return {"ok": True}


def normalize_routine_days(cadence: str, days: str) -> str:
    if cadence == "daily":
        return ""
    if cadence == "weekday":
        return "1,2,3,4,5"
    values = []
    for raw in (days or "").split(","):
        raw = raw.strip()
        if raw == "":
            continue
        if raw not in {"0", "1", "2", "3", "4", "5", "6"}:
            raise HTTPException(400, "Hari routine custom tidak valid")
        if raw not in values:
            values.append(raw)
    if cadence in {"weekly", "custom"} and not values:
        raise HTTPException(400, "Pilih minimal satu hari untuk cadence ini")
    return ",".join(values)


@app.post("/api/routines")
def create_routine(payload: RoutineIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    if payload.cadence not in {"daily", "weekly", "weekday", "custom"}:
        raise HTTPException(400, "Cadence routine tidak valid")
    if payload.status not in {"active", "paused", "archived"}:
        raise HTTPException(400, "Status routine tidak valid")
    ensure_routine_area(db, payload.module, payload.area_id)
    data = payload.model_dump()
    data["days"] = normalize_routine_days(payload.cadence, payload.days)
    item = Routine(**data)
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_routine(item)


@app.put("/api/routines/{item_id}")
def update_routine(item_id: int, payload: RoutineIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Routine, item_id)
    if not item:
        raise HTTPException(404, "Routine tidak ditemukan")
    validate_module(payload.module)
    if payload.cadence not in {"daily", "weekly", "weekday", "custom"}:
        raise HTTPException(400, "Cadence routine tidak valid")
    if payload.status not in {"active", "paused", "archived"}:
        raise HTTPException(400, "Status routine tidak valid")
    ensure_routine_area(db, payload.module, payload.area_id)
    data = payload.model_dump()
    data["days"] = normalize_routine_days(payload.cadence, payload.days)
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    return serialize_routine(item)


@app.delete("/api/routines/{item_id}")
def delete_routine(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Routine, item_id)
    if not item:
        raise HTTPException(404, "Routine tidak ditemukan")
    db.delete(item)
    db.commit()
    return {"ok": True}


@app.post("/api/routines/{item_id}/complete")
def complete_routine(item_id: int, payload: RoutineCompleteIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Routine, item_id)
    if not item:
        raise HTTPException(404, "Routine tidak ditemukan")
    existing = db.scalar(select(RoutineLog).where(RoutineLog.routine_id == item_id, RoutineLog.done_date == payload.done_date))
    if existing:
        existing.notes = payload.notes
    else:
        db.add(RoutineLog(routine_id=item_id, done_date=payload.done_date, notes=payload.notes))
    item.last_done_date = payload.done_date
    db.commit()
    return serialize_routine(item)


@app.post("/api/note-categories")
def create_note_category(payload: NoteCategoryIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = NoteCategory(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_note_category(item)


@app.post("/api/notes")
def create_note(payload: NoteIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    data = payload.model_dump()
    data["slug"] = unique_slug(db, payload.slug or payload.title)
    if payload.status == "published" and payload.visibility == "public":
        data["published_at"] = datetime.now(timezone.utc).replace(tzinfo=None)
    item = Note(**data)
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_note(item)


@app.put("/api/notes/{item_id}")
def update_note(item_id: int, payload: NoteIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Note, item_id)
    if not item:
        raise HTTPException(404, "Note tidak ditemukan")
    data = payload.model_dump()
    data["slug"] = unique_slug(db, payload.slug or payload.title, ignore_id=item_id)
    if payload.status == "published" and payload.visibility == "public" and not item.published_at:
        data["published_at"] = datetime.now(timezone.utc).replace(tzinfo=None)
    if payload.status != "published" or payload.visibility != "public":
        data["published_at"] = None
    for key, value in data.items():
        setattr(item, key, value)
    db.commit()
    return serialize_note(item)


def note_attachment_payloads(db: Session, note_id: int, base_url: str) -> list[dict]:
    items = db.scalars(
        select(Attachment)
        .where(Attachment.entity_type == "note", Attachment.entity_id == note_id)
        .order_by(Attachment.created_at.desc())
    ).all()
    payloads = []
    for item in items:
        data = attachment_json(item)
        data["preview_url"] = f"{base_url}{data['preview_url']}"
        data["download_url"] = f"{base_url}{data['download_url']}"
        data["public_url"] = f"{base_url}{data['public_url']}"
        payloads.append(data)
    return payloads


def note_or_404(db: Session, item_id: int) -> Note:
    item = db.get(Note, item_id)
    if not item:
        raise HTTPException(404, "Note tidak ditemukan")
    return item


def ensure_blog_note(item: Note) -> None:
    if item.entry_type not in {"draft_blog", "public_blog"}:
        raise HTTPException(400, "Publish hanya tersedia untuk Blog")


def blog_category_name(item: Note) -> str:
    return item.category.name if item.category else ""


def blog_slug(db: Session, item: Note) -> str:
    proposed = item.slug or item.title
    cleaned = slugify(proposed)
    if cleaned != item.slug:
        item.slug = unique_slug(db, cleaned, ignore_id=item.id)
        db.flush()
    return item.slug


def note_image_attachments(db: Session, note_id: int) -> list[Attachment]:
    return db.scalars(
        select(Attachment)
        .where(
            Attachment.entity_type == "note",
            Attachment.entity_id == note_id,
            Attachment.mime_type.like("image/%"),
        )
        .order_by(Attachment.created_at.asc())
    ).all()


def publish_image_filename(slug: str, index: int, image: Attachment) -> str:
    extension = Path(image.original_name).suffix.lower().lstrip(".")
    if not extension:
        extension = (image.mime_type.split("/", 1)[1] if "/" in image.mime_type else "png").lower()
    if extension == "jpeg":
        extension = "jpg"
    return f"{slug}-{index}.{extension}"


def sync_markdown_image_alt(content: str, image: Attachment, filename: str) -> str:
    # n8n replaces image links by matching the Markdown alt text against the uploaded filename.
    pattern = re.compile(r"!\[[^\]]*]\(([^)]*" + re.escape(image.id) + r"[^)]*)\)")
    content = pattern.sub(lambda match: f"![{filename}]({match.group(1)})", content)
    return content.replace(f"![{image.original_name}](", f"![{filename}](")


def publish_payload(item: Note, slug: str, content: str, image_urls: list[str]) -> dict:
    return {
        "action": "publish",
        "title": item.title,
        "date": d(item.note_date),
        "category": blog_category_name(item),
        "keyword": item.keywords or "",
        "slug": item.slug,
        "content": content,
        "images": image_urls,
    }


async def publish_images_to_n8n(client: httpx.AsyncClient, webhook_url: str, slug: str, images: list[Attachment]) -> tuple[list[str], list[str]]:
    uploaded_urls: list[str] = []
    filenames: list[str] = []
    for index, image in enumerate(images, 1):
        filename = publish_image_filename(slug, index, image)
        filenames.append(filename)
        with attachment_path(image).open("rb") as handle:
            response = await client.post(
                webhook_url,
                params={"type": "image", "slug": slug},
                files={"file": (filename, handle, image.mime_type)},
            )
        response.raise_for_status()
        data = response.json()
        if not data.get("url"):
            raise HTTPException(502, f"n8n image response tidak mengembalikan url untuk {filename}")
        uploaded_urls.append(str(data["url"]))
    return uploaded_urls, filenames


@app.post("/api/notes/{item_id}/publish")
async def publish_note(
    item_id: int,
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    item = note_or_404(db, item_id)
    ensure_blog_note(item)
    row = ai_settings_row(db)
    validate_webhook_url(row.publish_content_webhook_url)
    if not row.publish_content_webhook_url:
        raise HTTPException(409, "Blog Publish Content Webhook URL belum dikonfigurasi")
    # Bug #3 fix: image dikirim ke publish_image_webhook_url, bukan publish_content_webhook_url
    validate_webhook_url(row.publish_image_webhook_url)
    if not row.publish_image_webhook_url:
        raise HTTPException(409, "Blog Publish Image Webhook URL belum dikonfigurasi")
    slug = blog_slug(db, item)
    images = note_image_attachments(db, item.id)
    content = item.content or ""
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            image_urls, image_filenames = await publish_images_to_n8n(client, row.publish_image_webhook_url, slug, images)
            for image, filename in zip(images, image_filenames, strict=False):
                content = sync_markdown_image_alt(content, image, filename)
            payload = publish_payload(item, slug, content, image_urls)
            response = await client.post(row.publish_content_webhook_url, json=payload)
        response.raise_for_status()
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"n8n publish HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke n8n publish: {error}") from error
    item.status = "published"
    item.visibility = "public"
    if not item.published_at:
        item.published_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    db.refresh(item)
    return {"ok": True, "note": serialize_note(item), "payload": payload, "response": response.text[:1000]}


@app.post("/api/notes/{item_id}/unpublish")
async def unpublish_note(
    item_id: int,
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    item = note_or_404(db, item_id)
    ensure_blog_note(item)
    row = ai_settings_row(db)
    validate_webhook_url(row.publish_content_webhook_url)
    if not row.publish_content_webhook_url:
        raise HTTPException(409, "Blog Publish Webhook URL belum dikonfigurasi")
    slug = blog_slug(db, item)
    images = note_image_attachments(db, item.id)
    payload = {
        "action": "unpublish",
        "slug": slug,
        "image_filenames": [publish_image_filename(slug, index, image) for index, image in enumerate(images, 1)],
    }
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            response = await client.post(row.publish_content_webhook_url, json=payload)
        response.raise_for_status()
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"n8n unpublish HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke n8n unpublish: {error}") from error
    item.status = "ready"
    item.visibility = "internal"
    item.published_at = None
    db.commit()
    db.refresh(item)
    return {"ok": True, "note": serialize_note(item), "payload": payload, "response": response.text[:1000]}


@app.post("/api/notes/{item_id}/publish-images")
async def publish_note_images(
    item_id: int,
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    item = note_or_404(db, item_id)
    ensure_blog_note(item)
    row = ai_settings_row(db)
    # Bug #3 fix: image dikirim ke publish_image_webhook_url
    validate_webhook_url(row.publish_image_webhook_url)
    if not row.publish_image_webhook_url:
        raise HTTPException(409, "Blog Publish Image Webhook URL belum dikonfigurasi")
    slug = blog_slug(db, item)
    images = note_image_attachments(db, item.id)
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            image_urls, image_filenames = await publish_images_to_n8n(client, row.publish_image_webhook_url, slug, images)
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"n8n image HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke n8n image upload: {error}") from error
    return {"ok": True, "images": image_urls, "image_filenames": image_filenames}


@app.post("/api/notes/{item_id}/publish-content")
async def publish_note_content(
    item_id: int,
    _auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    item = note_or_404(db, item_id)
    ensure_blog_note(item)
    row = ai_settings_row(db)
    validate_webhook_url(row.publish_content_webhook_url)
    if not row.publish_content_webhook_url:
        raise HTTPException(409, "Blog Publish Webhook URL belum dikonfigurasi")
    slug = blog_slug(db, item)
    images = note_image_attachments(db, item.id)
    content = item.content or ""
    image_filenames = [publish_image_filename(slug, index, image) for index, image in enumerate(images, 1)]
    for image, filename in zip(images, image_filenames, strict=False):
        content = sync_markdown_image_alt(content, image, filename)
    payload = publish_payload(item, slug, content, [])
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            response = await client.post(row.publish_content_webhook_url, json=payload)
        response.raise_for_status()
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"n8n publish HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke n8n publish: {error}") from error
    item.status = "published"
    item.visibility = "public"
    if not item.published_at:
        item.published_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    db.refresh(item)
    return {"ok": True, "note": serialize_note(item), "payload": payload, "response": response.text[:1000]}


@app.delete("/api/notes/{item_id}")
def delete_note(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Note, item_id)
    if not item:
        raise HTTPException(404, "Note tidak ditemukan")
    delete_entity_attachments(db, "note", item_id)
    db.delete(item)
    db.commit()
    return {"ok": True}


@app.get("/api/attachments")
def list_attachments(entity_type: str, entity_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    entity_or_404(db, entity_type, entity_id)
    items = db.scalars(
        select(Attachment)
        .where(Attachment.entity_type == entity_type, Attachment.entity_id == entity_id)
        .order_by(Attachment.created_at.desc())
    ).all()
    return [attachment_json(item) for item in items]


@app.post("/api/attachments")
async def upload_attachment(
    entity_type: str = Form(...),
    entity_id: int = Form(...),
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    entity_or_404(db, entity_type, entity_id)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    relative_dir = Path(str(now.year), f"{now.month:02d}")
    stored = await store_upload(file, Path(settings.upload_dir) / relative_dir)
    item = Attachment(
        id=stored["id"],
        entity_type=entity_type,
        entity_id=entity_id,
        original_name=note_image_display_name(db, entity_type, entity_id, stored["mime_type"], stored["original_name"]),
        stored_name=stored["stored_name"],
        relative_path=str(relative_dir / stored["stored_name"]),
        mime_type=stored["mime_type"],
        file_size=stored["file_size"],
        uploaded_by=auth.user.id,
    )
    db.add(item)
    try:
        db.commit()
        db.refresh(item)
    except Exception:
        db.rollback()
        stored["path"].unlink(missing_ok=True)
        raise
    return attachment_json(item)


@app.get("/api/attachments/{attachment_id}/preview")
def preview_attachment(attachment_id: str, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Attachment, attachment_id)
    if not item:
        raise HTTPException(404, "Attachment tidak ditemukan")
    if not is_previewable(item.mime_type):
        raise HTTPException(415, "File tidak mendukung preview")
    return FileResponse(
        attachment_path(item), media_type=item.mime_type, filename=item.original_name, content_disposition_type="inline"
    )


@app.get("/api/attachments/{attachment_id}/download")
def download_attachment(attachment_id: str, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(Attachment, attachment_id)
    if not item:
        raise HTTPException(404, "Attachment tidak ditemukan")
    return FileResponse(
        attachment_path(item), media_type=item.mime_type, filename=item.original_name, content_disposition_type="attachment"
    )


@app.delete("/api/attachments/{attachment_id}")
def delete_attachment(attachment_id: str, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(Attachment, attachment_id)
    if not item:
        raise HTTPException(404, "Attachment tidak ditemukan")
    try:
        attachment_path(item).unlink(missing_ok=True)
    except HTTPException:
        pass
    db.delete(item)
    db.commit()
    return {"ok": True}


def validate_work_asset_payload(payload: WorkAssetIn, db: Session) -> None:
    if payload.asset_type not in {"deck", "datasheet", "document", "image", "link", "other"}:
        raise HTTPException(400, "Tipe asset tidak valid")
    if payload.status not in {"ready", "draft", "archived"}:
        raise HTTPException(400, "Status asset tidak valid")
    if payload.related_module and payload.related_module not in {"workspace", "ardspace"}:
        raise HTTPException(400, "Area terkait tidak valid")
    if payload.related_project_id and not db.get(Project, payload.related_project_id):
        raise HTTPException(400, "Project terkait tidak ditemukan")


@app.post("/api/work-assets")
async def create_work_asset(
    title: str = Form(...),
    asset_type: str = Form("deck"),
    category: str = Form(""),
    tags: str = Form(""),
    description: str = Form(""),
    related_module: str = Form(""),
    related_project_id: int | None = Form(None),
    status: str = Form("ready"),
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_csrf),
    db: Session = Depends(get_db),
):
    payload = WorkAssetIn(
        title=title,
        asset_type=asset_type,
        category=category,
        tags=tags,
        description=description,
        related_module=related_module,
        related_project_id=related_project_id,
        status=status,
    )
    validate_work_asset_payload(payload, db)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    relative_dir = Path("worknowledge", str(now.year), f"{now.month:02d}")
    stored = await store_upload(file, Path(settings.upload_dir) / relative_dir)
    item = WorkAsset(
        **payload.model_dump(),
        original_name=stored["original_name"],
        stored_name=stored["stored_name"],
        relative_path=str(relative_dir / stored["stored_name"]),
        mime_type=stored["mime_type"],
        file_size=stored["file_size"],
        uploaded_by=auth.user.id,
    )
    db.add(item)
    try:
        db.commit()
        db.refresh(item)
    except Exception:
        db.rollback()
        stored["path"].unlink(missing_ok=True)
        raise
    return serialize_work_asset(item)


@app.put("/api/work-assets/{item_id}")
def update_work_asset(item_id: int, payload: WorkAssetIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(WorkAsset, item_id)
    if not item:
        raise HTTPException(404, "Asset tidak ditemukan")
    validate_work_asset_payload(payload, db)
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    db.commit()
    return serialize_work_asset(item)


@app.delete("/api/work-assets/{item_id}")
def delete_work_asset(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(WorkAsset, item_id)
    if not item:
        raise HTTPException(404, "Asset tidak ditemukan")
    try:
        work_asset_path(item).unlink(missing_ok=True)
    except HTTPException:
        pass
    db.delete(item)
    db.commit()
    return {"ok": True}


@app.get("/api/work-assets/{item_id}/preview")
def preview_work_asset(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(WorkAsset, item_id)
    if not item:
        raise HTTPException(404, "Asset tidak ditemukan")
    if not is_previewable(item.mime_type):
        raise HTTPException(415, "File belum mendukung preview browser")
    return FileResponse(work_asset_path(item), media_type=item.mime_type, filename=item.original_name, content_disposition_type="inline")


@app.get("/api/work-assets/{item_id}/download")
def download_work_asset(item_id: int, _auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    item = db.get(WorkAsset, item_id)
    if not item:
        raise HTTPException(404, "Asset tidak ditemukan")
    return FileResponse(work_asset_path(item), media_type=item.mime_type, filename=item.original_name, content_disposition_type="attachment")


@app.get("/media/{attachment_id}")
def public_media(attachment_id: str, db: Session = Depends(get_db)):
    item = db.get(Attachment, attachment_id)
    if not item or item.entity_type != "note":
        raise HTTPException(404, "Media tidak ditemukan")
    note = db.get(Note, item.entity_id)
    if not note or note.status != "published" or note.visibility != "public":
        raise HTTPException(404, "Media tidak ditemukan")
    disposition = "inline" if is_previewable(item.mime_type) else "attachment"
    return FileResponse(attachment_path(item), media_type=item.mime_type, filename=item.original_name, content_disposition_type=disposition)


@app.get("/notes", response_class=HTMLResponse)
def public_notes(request: Request, db: Session = Depends(get_db)):
    notes = db.scalars(
        select(Note)
        .where(Note.status == "published", Note.visibility == "public")
        .order_by(Note.published_at.desc(), Note.note_date.desc())
    ).all()
    return templates.TemplateResponse(request, "public_notes.html", {"app_name": settings.app_name, "notes": notes})


@app.get("/notes/{slug}", response_class=HTMLResponse)
def public_note(request: Request, slug: str, db: Session = Depends(get_db)):
    note = db.scalar(
        select(Note).where(Note.slug == slug, Note.status == "published", Note.visibility == "public")
    )
    if not note:
        raise HTTPException(404, "Tulisan tidak ditemukan")
    rendered = Markup(md.render(note.content))
    return templates.TemplateResponse(
        request,
        "public_note.html",
        {"app_name": settings.app_name, "note": note, "rendered": rendered},
    )


@app.get("/api/ai/settings")
def mask_key(encrypted_text: str) -> str:
    if not encrypted_text:
        return ""
    try:
        raw = decrypt_text(encrypted_text)
        if len(raw) <= 8:
            return raw[:2] + "***"
        return raw[:4] + "***" + raw[-3:]
    except Exception:
        return "***"

@app.get("/api/ai/settings")
def get_ai_settings(_auth: AuthContext = Depends(get_auth_context), db: Session = Depends(get_db)):
    row = ai_settings_row(db)
    return {
        "ardnotes_blog_webhook_url": row.publish_content_webhook_url,
        "token_configured": bool(row.encrypted_bearer_token),
        "deepseek_configured": bool(row.encrypted_deepseek_key),
        "masked_deepseek_key": mask_key(row.encrypted_deepseek_key),
        "gemini_configured": bool(row.encrypted_gemini_key),
        "masked_gemini_key": mask_key(row.encrypted_gemini_key),
        "chatgpt_configured": bool(row.encrypted_chatgpt_key),
        "masked_chatgpt_key": mask_key(row.encrypted_chatgpt_key),
        "custom_configured": bool(row.encrypted_custom_key),
        "masked_custom_key": mask_key(row.encrypted_custom_key),
        "custom_api_url": row.custom_api_url,
        "ai_capture_mode": row.ai_capture_mode,
        "deepseek_model": settings.deepseek_model,
    }


@app.put("/api/ai/settings")
def put_ai_settings(payload: AISettingsIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_webhook_url(payload.ardnotes_blog_webhook_url)
    if payload.ai_capture_mode not in {"deepseek", "gemini", "chatgpt", "custom"}:
        raise HTTPException(400, "Mode AI Provider tidak valid")
    row = ai_settings_row(db)
    row.publish_content_webhook_url = payload.ardnotes_blog_webhook_url.strip()
    row.ai_capture_mode = payload.ai_capture_mode

    if payload.clear_token:
        row.encrypted_bearer_token = ""
    elif payload.bearer_token:
        row.encrypted_bearer_token = encrypt_text(payload.bearer_token)

    if payload.clear_deepseek_key:
        row.encrypted_deepseek_key = ""
    elif payload.deepseek_api_key:
        row.encrypted_deepseek_key = encrypt_text(payload.deepseek_api_key)
        
    if payload.clear_gemini_key:
        row.encrypted_gemini_key = ""
    elif payload.gemini_api_key:
        row.encrypted_gemini_key = encrypt_text(payload.gemini_api_key)
        
    if payload.clear_chatgpt_key:
        row.encrypted_chatgpt_key = ""
    elif payload.chatgpt_api_key:
        row.encrypted_chatgpt_key = encrypt_text(payload.chatgpt_api_key)
        
    if payload.clear_custom_key:
        row.encrypted_custom_key = ""
    elif payload.custom_api_key:
        row.encrypted_custom_key = encrypt_text(payload.custom_api_key)
        
    if payload.custom_api_url:
        row.custom_api_url = payload.custom_api_url.strip()

    db.commit()
    return {
        "ok": True,
        "deepseek_configured": bool(row.encrypted_deepseek_key),
        "token_configured": bool(row.encrypted_bearer_token),
    }


async def call_n8n(url: str, token: str, payload: dict) -> dict:
    validate_webhook_url(url)
    if not url:
        raise HTTPException(409, "Webhook belum dikonfigurasi")
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        async with httpx.AsyncClient(timeout=settings.ai_timeout_seconds) as client:
            response = await client.post(url, json=payload, headers=headers)
        response.raise_for_status()
    except httpx.TimeoutException as error:
        raise HTTPException(504, "Webhook n8n timeout") from error
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"n8n merespons HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke n8n: {error}") from error
    try:
        return response.json()
    except ValueError:
        return {"message": response.text}


def deepseek_key(row: AISettings) -> str:
    if row.encrypted_deepseek_key:
        return decrypt_text(row.encrypted_deepseek_key)
    return settings.deepseek_api_key


def default_workspace_category_id(db: Session) -> int | None:
    category = db.scalar(select(Category).where(Category.module == "workspace").order_by(Category.sort_order, Category.id))
    return category.id if category else None


def normalized_ai_items(raw_items: list, module: str, db: Session) -> list[dict]:
    allowed_types = {"project", "activity", "task", "note"}
    allowed_status = {"todo", "doing", "done", "active", "draft", "ready"}
    default_category = default_workspace_category_id(db) if module == "workspace" else None
    normalized: list[dict] = []
    for raw in raw_items:
        if not isinstance(raw, dict):
            continue
        entity_type = str(raw.get("entity_type") or raw.get("type") or "activity").strip().lower()
        if entity_type not in allowed_types:
            entity_type = "activity"
        title = str(raw.get("title") or raw.get("name") or "").strip()[:240]
        if not title:
            continue
        estimate = raw.get("estimate_minutes", 0)
        try:
            estimate = max(0, int(estimate or 0))
        except (TypeError, ValueError):
            estimate = 0
        common = {
            "entity_type": entity_type,
            "title": title,
            "notes": str(raw.get("notes") or raw.get("description") or "").strip(),
            "status": str(raw.get("status") or ("active" if entity_type == "project" else "todo")).strip().lower(),
        }
        if common["status"] not in allowed_status:
            common["status"] = "active" if entity_type == "project" else "todo"
        if entity_type == "project":
            normalized.append(
                {
                    "entity_type": "project",
                    "module": module,
                    "category_id": default_category if module == "workspace" else None,
                    "name": title,
                    "description": common["notes"],
                    "deadline": raw.get("deadline") or raw.get("due_date") or None,
                    "status": common["status"] if common["status"] in {"active", "done", "archived"} else "active",
                }
            )
        elif entity_type == "task":
            project_id = raw.get("project_id")
            if not project_id:
                entity_type = "activity"
            else:
                normalized.append(
                    {
                        "entity_type": "task",
                        "project_id": int(project_id),
                        "title": title,
                        "notes": common["notes"],
                        "quadrant": raw.get("quadrant") if raw.get("quadrant") in {"Q1", "Q2", "Q3", "Q4"} else "Q2",
                        "status": common["status"] if common["status"] in {"todo", "doing", "done"} else "todo",
                        "progress": 100 if common["status"] == "done" else 0,
                        "timebox_date": raw.get("timebox_date") or raw.get("due_date") or None,
                        "timebox_start": raw.get("timebox_start") or None,
                        "timebox_end": raw.get("timebox_end") or None,
                        "estimate_minutes": estimate,
                        "actual_minutes": 0,
                    }
                )
                continue
        if entity_type == "activity":
            normalized.append(
                {
                    "entity_type": "activity",
                    "module": module,
                    "category_id": default_category if module == "workspace" else None,
                    "activity_type": raw.get("activity_type") or "general_task",
                    "title": title,
                    "notes": common["notes"],
                    "outcome": str(raw.get("outcome") or "").strip(),
                    "quadrant": raw.get("quadrant") if raw.get("quadrant") in {"Q1", "Q2", "Q3", "Q4"} else "Q2",
                    "status": common["status"] if common["status"] in {"todo", "doing", "done"} else "todo",
                    "timebox_date": raw.get("timebox_date") or raw.get("due_date") or None,
                    "timebox_start": raw.get("timebox_start") or None,
                    "timebox_end": raw.get("timebox_end") or None,
                    "estimate_minutes": estimate,
                    "actual_minutes": 0,
                }
            )
        elif entity_type == "note":
            normalized.append(
                {
                    "entity_type": "note",
                    "category_id": None,
                    "entry_type": raw.get("entry_type") or "journal",
                    "title": title,
                    "slug": "",
                    "content": common["notes"] or title,
                    "keywords": ", ".join(raw.get("tags") or []) if isinstance(raw.get("tags"), list) else str(raw.get("tags") or ""),
                    "status": common["status"] if common["status"] in {"draft", "ready"} else "draft",
                    "visibility": "internal",
                    "note_date": raw.get("note_date") or date.today().isoformat(),
                }
            )
    return normalized


def parse_ai_json(content: str) -> dict:
    import re

    text = content.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except ValueError:
        match = re.search(r"\{.*\}", text, flags=re.S)
        if not match:
            raise HTTPException(502, "DeepSeek tidak mengembalikan JSON")
        return json.loads(match.group(0))


async def call_ai_completion(system_prompt: str, user_prompt: str, row: AISettings) -> str:
    provider = row.ai_capture_mode
    timeout = settings.ai_timeout_seconds
    
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            if provider == "gemini":
                key = decrypt_text(row.encrypted_gemini_key) if row.encrypted_gemini_key else ""
                if not key: raise HTTPException(409, "Gemini API key belum dikonfigurasi")
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={key}"
                payload = {
                    "contents": [{"parts": [{"text": user_prompt}]}],
                    "systemInstruction": {"parts": [{"text": system_prompt}]},
                    "generationConfig": {"temperature": 0.15}
                }
                response = await client.post(url, json=payload, headers={"Content-Type": "application/json"})
                response.raise_for_status()
                data = response.json()
                return data.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text", "")
                
            elif provider in ["chatgpt", "custom", "deepseek"]:
                if provider == "chatgpt":
                    key = decrypt_text(row.encrypted_chatgpt_key) if row.encrypted_chatgpt_key else ""
                    if not key: raise HTTPException(409, "ChatGPT API key belum dikonfigurasi")
                    url = "https://api.openai.com/v1/chat/completions"
                    model = "gpt-4o-mini"
                elif provider == "custom":
                    key = decrypt_text(row.encrypted_custom_key) if row.encrypted_custom_key else ""
                    url = row.custom_api_url
                    if not url: raise HTTPException(409, "Custom API URL belum dikonfigurasi")
                    model = "default-model"
                else: # deepseek
                    key = decrypt_text(row.encrypted_deepseek_key) if row.encrypted_deepseek_key else ""
                    if not key: raise HTTPException(409, "DeepSeek API key belum dikonfigurasi")
                    url = "https://api.deepseek.com/chat/completions"
                    model = settings.deepseek_model

                headers = {"Content-Type": "application/json"}
                if key:
                    headers["Authorization"] = f"Bearer {key}"

                payload = {
                    "model": model,
                    "temperature": 0.15,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ]
                }
                response = await client.post(url, json=payload, headers=headers)
                response.raise_for_status()
                data = response.json()
                return data.get("choices", [{}])[0].get("message", {}).get("content", "")
                
            else:
                raise HTTPException(400, "AI Provider tidak didukung")
                
    except httpx.TimeoutException as error:
        raise HTTPException(504, f"{provider.capitalize()} timeout") from error
    except httpx.HTTPStatusError as error:
        raise HTTPException(502, f"{provider.capitalize()} HTTP {error.response.status_code}: {error.response.text[:500]}") from error
    except httpx.RequestError as error:
        raise HTTPException(502, f"Tidak dapat terhubung ke {provider.capitalize()}: {error}") from error

async def call_ai_capture(payload: AICaptureIn, db: Session) -> dict:
    row = ai_settings_row(db)
    context = ai_context(db, payload.module)
    today_value = date.today().isoformat()
    revision_block = ""
    if payload.draft:
        revision_block = f"\nDRAFT_JSON_SEBELUMNYA:\n{json.dumps(payload.draft, ensure_ascii=False)}\nINSTRUKSI_REVISI:\n{payload.revision}"
    system_prompt = (
        "Kamu adalah parser Automation Capture untuk personal OS bernama Paralife AI. "
        "Balas hanya JSON valid, tanpa markdown. Jangan mengarang project_id. "
        "Gunakan entity_type hanya project, activity, task, atau note. "
        "Untuk workspace, gunakan category_id dari daftar kategori bila relevan; jika ragu null. "
        "Untuk workspace, baca playbooks sebagai standar SOP. Pilih playbook relevan berdasarkan input, area, project, atau keyword; "
        "pakai checklist/expected_output/default_task_pattern untuk memperkaya notes atau memecah pekerjaan serius. "
        "Follow-up/chat kecil jangan dibuat berlebihan kecuali terkait project, leads, opportunity, meeting, POC, sizing, proposal, atau customer yang jelas. "
        "Untuk ardspace, routines adalah habit/recurring, bukan playbook. "
        "Task hanya boleh dibuat bila project_id eksplisit tersedia dari context. Kalau tidak, jadikan activity. "
        "Tanggal harus YYYY-MM-DD atau null. Estimasi selalu integer menit. "
        "Schema: {capture_title:string, summary:string, confidence:'low'|'medium'|'high', questions:string[], items:[object]}."
    )
    user_prompt = (
        f"TANGGAL_HARI_INI: {today_value}\nTIMEZONE: {settings.timezone}\nTARGET_MODULE: {payload.module}\n"
        f"CONTEXT_JSON:\n{json.dumps(context, ensure_ascii=False)}\n"
        f"INPUT_CAPTURE:\n{payload.text}{revision_block}"
    )
    content = await call_ai_completion(system_prompt, user_prompt, row)
    parsed = parse_ai_json(content)
    items = normalized_ai_items(parsed.get("items") or [], payload.module, db)
    return {
        "provider": row.ai_capture_mode,
        "mode": "revision" if payload.draft else "capture",
        "capture_title": parsed.get("capture_title") or "Automation Capture",
        "summary": parsed.get("summary") or "",
        "confidence": parsed.get("confidence") or "medium",
        "questions": parsed.get("questions") or [],
        "items": items,
        "raw": parsed,
    }


def ai_serialize_task(item: Task) -> dict:
    notes = str(item.notes or "").strip()
    if len(notes) > 100: notes = notes[:97] + "..."
    return {
        "id": item.id,
        "title": item.title,
        "activity_type": item.activity_type,
        "notes": notes,
        "status": item.status,
        "timebox_date": d(item.timebox_date),
        "estimate_minutes": item.estimate_minutes,
    }

def ai_serialize_project(item: Project) -> dict:
    active_tasks = [t for t in item.tasks if t.status not in ("done", "archived")]
    return {
        "id": item.id,
        "name": item.name,
        "deadline": d(item.deadline),
        "status": item.status,
        "tasks": [ai_serialize_task(t) for t in active_tasks],
    }

def ai_serialize_activity(item: Activity) -> dict:
    notes = str(item.notes or "").strip()
    if len(notes) > 100: notes = notes[:97] + "..."
    return {
        "id": item.id,
        "title": item.title,
        "notes": notes,
        "status": item.status,
        "timebox_date": d(item.timebox_date),
        "estimate_minutes": item.estimate_minutes,
    }

def ai_context(db: Session, module: str) -> dict:
    projects = db.scalars(select(Project).where(Project.module == module, Project.status.notin_(["done", "archived"])).order_by(Project.id)).unique().all()
    activities = db.scalars(select(Activity).where(Activity.module == module, Activity.status != "done")).all()
    categories = db.scalars(select(Category).where(Category.module == module)).all()
    areas = db.scalars(select(Area).where(Area.module == module, Area.status != "archived")).all()
    routines = db.scalars(select(Routine).where(Routine.module == module, Routine.status != "archived")).all()
    playbooks = db.scalars(select(Playbook).where(Playbook.module == module, Playbook.status != "archived")).all() if module == "workspace" else []
    return {
        "module": module,
        "categories": [{"id": c.id, "name": c.name} for c in categories],
        "projects": [ai_serialize_project(item) for item in projects],
        "activities": [ai_serialize_activity(item) for item in activities],
        "areas": [{"id": a.id, "name": a.name} for a in areas],
        "routines": [{"id": r.id, "title": r.title, "cadence": r.cadence, "days": r.days} for r in routines],
        "playbooks": [{"id": p.id, "title": p.title, "trigger_context": p.trigger_context} for p in playbooks],
        "timezone": settings.timezone,
    }


def command_day_context(db: Session) -> dict:
    return {
        "module": "mixed",
        "workspace": ai_context(db, "workspace"),
        "ardspace": ai_context(db, "ardspace"),
        "timezone": settings.timezone,
    }


def normalize_plan_action(raw: dict, db: Session) -> dict | None:
    if not isinstance(raw, dict):
        return None
    
    # Flatten nested data if AI wraps output (catching data, params, payload, etc)
    for wrapper in ["data", "params", "parameters", "payload", "args", "details", "attributes"]:
        if wrapper in raw and isinstance(raw[wrapper], dict) and raw.get("type"):
            action_type = raw.get("type")
            raw = raw[wrapper]
            raw["action"] = action_type
            break
        
    action = str(raw.get("action") or "").strip().lower()
    if not action and str(raw.get("type") or "").strip().lower() in {"create_project", "create_task", "create_activity", "update_timebox", "reschedule", "suggest_routine"}:
        action = str(raw.get("type") or "").strip().lower()
    module = str(raw.get("module") or "workspace").strip().lower()
    if module not in {"workspace", "ardspace"}:
        module = "workspace"
    default_category = default_workspace_category_id(db) if module == "workspace" else None
    if action == "create_project":
        name = str(raw.get("name") or raw.get("title") or "").strip()[:200]
        if not name:
            return None
        category_id = raw.get("category_id") if module == "workspace" else None
        if module == "workspace" and not db.get(Category, category_id or 0):
            category_id = default_category
        return {
            "action": "create_project",
            "temp_ref": str(raw.get("temp_ref") or raw.get("ref") or "").strip(),
            "module": module,
            "category_id": category_id,
            "name": name,
            "description": str(raw.get("description") or raw.get("notes") or "").strip(),
            "deadline": raw.get("deadline") or raw.get("due_date") or None,
            "status": "active",
        }
    if action == "create_task":
        title = str(raw.get("title") or "").strip()[:240]
        if not title:
            return None
        project_id = raw.get("project_id")
        project_ref = str(raw.get("project_ref") or raw.get("temp_project_ref") or "").strip()
        if not project_id and not project_ref:
            return None
        return {
            "action": "create_task",
            "module": module,
            "project_id": int(project_id) if project_id else None,
            "project_ref": project_ref,
            "title": title,
            "notes": str(raw.get("notes") or "").strip(),
            "quadrant": raw.get("quadrant") if raw.get("quadrant") in {"Q1", "Q2", "Q3", "Q4"} else "Q2",
            "status": "todo",
            "progress": 0,
            "timebox_date": raw.get("timebox_date") or raw.get("due_date") or None,
            "timebox_start": raw.get("timebox_start") or None,
            "timebox_end": raw.get("timebox_end") or None,
            "estimate_minutes": max(0, int(raw.get("estimate_minutes") or 0)),
            "actual_minutes": 0,
        }
    if action == "create_activity":
        title = str(raw.get("title") or "").strip()[:240]
        if not title:
            return None
        category_id = raw.get("category_id") if module == "workspace" else None
        if module == "workspace" and not db.get(Category, category_id or 0):
            category_id = default_category
        return {
            "action": "create_activity",
            "module": module,
            "category_id": category_id,
            "activity_type": raw.get("activity_type") or "general_task",
            "title": title,
            "notes": str(raw.get("notes") or "").strip(),
            "outcome": str(raw.get("outcome") or "").strip(),
            "quadrant": raw.get("quadrant") if raw.get("quadrant") in {"Q1", "Q2", "Q3", "Q4"} else "Q2",
            "status": "todo",
            "timebox_date": raw.get("timebox_date") or raw.get("due_date") or None,
            "timebox_start": raw.get("timebox_start") or None,
            "timebox_end": raw.get("timebox_end") or None,
            "estimate_minutes": max(0, int(raw.get("estimate_minutes") or 0)),
            "actual_minutes": 0,
        }
    if action in {"update_timebox", "reschedule"}:
        entity_type = str(raw.get("entity_type") or "").strip().lower()
        if entity_type not in {"task", "activity"} or not raw.get("id") or not raw.get("timebox_date"):
            return None
        return {
            "action": "update_timebox",
            "entity_type": entity_type,
            "id": int(raw.get("id")),
            "title": str(raw.get("title") or "").strip(),
            "timebox_date": raw.get("timebox_date"),
            "timebox_start": raw.get("timebox_start") or None,
            "timebox_end": raw.get("timebox_end") or None,
            "estimate_minutes": max(0, int(raw.get("estimate_minutes") or 0)),
            "reason": str(raw.get("reason") or "").strip(),
        }
    if action == "suggest_routine":
        return {
            "action": "suggest_routine",
            "module": module,
            "title": str(raw.get("title") or "").strip()[:200],
            "reason": str(raw.get("reason") or raw.get("description") or "").strip(),
        }
    return None


def normalize_plan_actions(raw_actions: list, db: Session) -> list[dict]:
    normalized = []
    for raw in raw_actions or []:
        item = normalize_plan_action(raw, db)
        if item:
            normalized.append(item)
    return normalized


def normalize_plan_actions_with_drops(raw_actions: list, db: Session) -> tuple[list[dict], list[dict]]:
    normalized = []
    dropped = []
    for index, raw in enumerate(raw_actions or []):
        item = normalize_plan_action(raw, db)
        if item:
            normalized.append(item)
        else:
            dropped.append({"index": index, "action": raw.get("action") if isinstance(raw, dict) else None, "raw": raw})
    return normalized, dropped


def normalize_schedule_items(raw_items: list, plan_date: date, db: Session, deferred: bool = False) -> tuple[list[dict], list[dict]]:
    normalized = []
    dropped = []
    for index, raw in enumerate(raw_items or []):
        if not isinstance(raw, dict):
            dropped.append({"index": index, "action": "schedule", "raw": raw})
            continue
        entity_type = str(raw.get("entity_type") or raw.get("type") or raw.get("entity") or "task").strip().lower()
        if entity_type not in {"task", "activity"} or not raw.get("id"):
            dropped.append({"index": index, "action": "schedule", "raw": raw})
            continue
        entity_id = int(raw.get("id"))
        item = db.get(Task if entity_type == "task" else Activity, entity_id)
        if not item:
            dropped.append({"index": index, "action": "schedule", "raw": raw})
            continue
        schedule_date = raw.get("timebox_date") or raw.get("date") or raw.get("suggested_date") or plan_date.isoformat()
        normalized.append({
            "action": "update_timebox",
            "entity_type": entity_type,
            "id": entity_id,
            "title": str(raw.get("title") or getattr(item, "title", "") or "").strip(),
            "timebox_date": schedule_date,
            "timebox_start": raw.get("timebox_start") or raw.get("start") or None,
            "timebox_end": raw.get("timebox_end") or raw.get("end") or None,
            "estimate_minutes": max(0, int(raw.get("estimate_minutes") or raw.get("duration_minutes") or getattr(item, "estimate_minutes", 0) or 0)),
            "reason": str(raw.get("reason") or ("Ditunda dari jadwal hari ini" if deferred else "")).strip(),
            "deferred": deferred,
        })
    return normalized, dropped


def plan_intent_instruction(payload: AIPlanIn) -> str:
    intent = payload.intent if payload.intent in {"schedule_day", "single_item", "bulk_tasks", "project_breakdown", "reschedule"} else "schedule_day"
    target_type = payload.target_type if payload.target_type in {"auto", "task", "activity", "project"} else "auto"
    common = (
        f"INTENT: {intent}\nTARGET_TYPE: {target_type}\n"
        f"PROJECT_ID_PILIHAN_USER: {payload.project_id or ''}\nCATEGORY_ID_PILIHAN_USER: {payload.category_id or ''}\n"
        f"BOLEH_BUAT_PROJECT_BARU: {payload.create_project}\nMAX_ITEMS: {max(1, min(payload.max_items or 8, 20))}\n"
        f"PREFERRED_START: {payload.preferred_start}\nPREFERRED_END: {payload.preferred_end}\n"
    )
    rules = {
        "single_item": (
            "Mode single_item: hasilkan tepat 1 action utama. Jika target task, gunakan project_id pilihan user; "
            "jika tidak ada project_id dan create_project true, buat create_project dengan temp_ref lalu 1 create_task. "
            "Jika target activity atau instruksi tampak seperti meeting/event/admin one-off, gunakan create_activity."
        ),
        "bulk_tasks": (
            "Mode bulk_tasks: pecah instruksi user menjadi beberapa action, maksimal MAX_ITEMS. "
            "Jika item adalah task, tempatkan di project_id pilihan user atau buat project baru hanya jika create_project true. "
            "Jangan membuat project baru untuk setiap task kecuali topiknya jelas berbeda."
        ),
        "project_breakdown": (
            "Mode project_breakdown: wajib hasilkan 1 create_project dengan temp_ref yang pendek, "
            "lalu 2 sampai MAX_ITEMS create_task memakai project_ref yang sama. "
            "Gunakan category_id pilihan user untuk Workspace jika tersedia."
        ),
        "reschedule": (
            "Mode reschedule: jangan membuat project, task, atau activity baru. "
            "Hanya gunakan update_timebox untuk task/activity existing dari context sesuai catatan user."
        ),
        "schedule_day": (
            "Mode schedule_day adalah jalur Schedule / Arrange Day, bukan input task. "
            "Jangan membuat project, task, atau activity baru. Pilih task/activity existing dari context, estimasi durasi jika kosong, "
            "susun runtutan jam dalam slot PREFERRED_START sampai PREFERRED_END, dan pindahkan item yang tidak muat ke deferred. "
            "Balas dengan schedule:[{entity_type,id,title,date,start,end,estimate_minutes,reason}] dan deferred:[{entity_type,id,title,suggested_date,reason}]. "
            "Setiap item schedule wajib punya id existing dari context."
        ),
    }
    return common + rules[intent]


async def call_ai_day_plan(payload: AIPlanIn, db: Session) -> dict:
    row = ai_settings_row(db)
    context = command_day_context(db) if payload.module == "mixed" else ai_context(db, payload.module)
    revision_block = ""
    if payload.draft:
        revision_block = f"\nDRAFT_JSON_SEBELUMNYA:\n{json.dumps(payload.draft, ensure_ascii=False)}\nINSTRUKSI_REVISI:\n{payload.revision}"
    system_prompt = (
        "Kamu adalah Command Day planner untuk Paralife AI. Balas hanya JSON valid tanpa markdown. "
        "Tugasmu membuat draft actions yang akan direview user sebelum diterapkan. "
        "Bedakan Workspace dan Ardspace. Workspace memakai category_id untuk project/activity jika tersedia. "
        "Ardspace tidak memakai category_id. Task harus selalu berada di project. "
        "Jika perlu membuat project baru lalu task di dalamnya, buat action create_project dengan temp_ref, "
        "lalu create_task dengan project_ref yang sama. Jangan mengarang project_id; pakai project_id hanya dari context. "
        "Gunakan create_activity untuk meeting/event/admin one-off. Gunakan suggest_routine untuk hal recurring/never-ending; "
        "jangan jadikan recurring sebagai project/task. "
        "Gunakan action hanya: create_project, create_task, create_activity, update_timebox, suggest_routine. "
        "Hormati INTENT dan TARGET_TYPE dari user. Jangan mengembalikan action yang tidak sesuai intent. "
        "Tanggal harus YYYY-MM-DD. Jam HH:MM. Estimasi integer menit. "
                "Schema: {plan_title:string, summary:string, load_status:'light'|'ok'|'heavy', confidence:'low'|'medium'|'high', "
        "questions:string[], actions:[object], schedule:[object], deferred:[object]}. "
        "PENTING: Objek dalam array actions WAJIB berupa flat JSON. Contoh BENAR: {\"action\": \"create_task\", \"title\": \"X\", \"project_ref\": 1}. Contoh SALAH: {\"type\": \"create_task\", \"params\": {\"title\": \"X\"}}. Dilarang membungkus parameter ke dalam nested object apapun! "
        "Untuk INTENT schedule_day, isi schedule/deferred dan biarkan actions kosong kecuali benar-benar perlu update_timebox manual. "
        "Untuk jalur Capture / Create Work, isi actions."
    )
    user_prompt = (
        f"TANGGAL_PLAN: {payload.date.isoformat()}\nTIMEZONE: {settings.timezone}\nMODE: {payload.module}\n"
        f"{plan_intent_instruction(payload)}\nCATATAN_USER:\n{payload.note}\n"
        f"CONTEXT_JSON:\n{json.dumps(context, ensure_ascii=False)}{revision_block}"
    )
    content = await call_ai_completion(system_prompt, user_prompt, row)
    parsed = parse_ai_json(content)
    raw_actions = parsed.get("actions") or []
    actions, dropped_actions = normalize_plan_actions_with_drops(raw_actions, db)
    raw_schedule = parsed.get("schedule") or parsed.get("today_schedule") or parsed.get("timeline") or []
    raw_deferred = parsed.get("deferred") or parsed.get("deferred_items") or []
    schedule_actions, dropped_schedule = normalize_schedule_items(raw_schedule, payload.date, db)
    deferred_actions, dropped_deferred = normalize_schedule_items(raw_deferred, payload.date, db, deferred=True)
    if payload.intent == "schedule_day":
        actions = [*schedule_actions, *deferred_actions, *actions]
    elif schedule_actions or deferred_actions:
        actions.extend([*schedule_actions, *deferred_actions])
    dropped_actions.extend([*dropped_schedule, *dropped_deferred])
    warnings = []
    if dropped_actions:
        warnings.append(f"{len(dropped_actions)} action AI dibuang karena tidak valid atau kurang konteks.")
    if (raw_actions or raw_schedule or raw_deferred) and not actions:
        warnings.append("Tidak ada schedule/action yang siap diterapkan. Pastikan AI memilih id task/activity existing dari context.")
    return {
        "provider": row.ai_capture_mode,
        "mode": "day_plan_revision" if payload.draft else "day_plan",
        "intent": payload.intent,
        "plan_title": parsed.get("plan_title") or "Command Day Plan",
        "summary": parsed.get("summary") or "",
        "load_status": parsed.get("load_status") or "ok",
        "confidence": parsed.get("confidence") or "medium",
        "questions": parsed.get("questions") or [],
        "actions": actions,
        "updates": [item for item in actions if item.get("action") == "update_timebox"],
        "schedule": [item for item in actions if item.get("action") == "update_timebox" and not item.get("deferred")],
        "deferred": [item for item in actions if item.get("action") == "update_timebox" and item.get("deferred")],
        "warnings": warnings,
        "dropped_actions": dropped_actions,
        "raw": parsed,
    }


@app.post("/api/ai/test")
async def test_ai(_auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    row = ai_settings_row(db)
    provider = row.ai_capture_mode
    if provider == "gemini" and not row.encrypted_gemini_key:
        raise HTTPException(409, "Gemini API key belum dikonfigurasi")
    elif provider == "chatgpt" and not row.encrypted_chatgpt_key:
        raise HTTPException(409, "ChatGPT API key belum dikonfigurasi")
    elif provider == "custom" and not row.custom_api_url:
        raise HTTPException(409, "Custom API URL belum dikonfigurasi (Key opsional)")
    elif provider == "deepseek" and not row.encrypted_deepseek_key:
        raise HTTPException(409, "DeepSeek API key belum dikonfigurasi")
        
    return {"ok": True, "response": {"provider": provider, "configured": True}}


@app.post("/api/ai/capture")
async def ai_capture(payload: AICaptureIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    validate_module(payload.module)
    return await call_ai_capture(payload, db)


@app.post("/api/ai/plan-day")
async def ai_plan_day(payload: AIPlanIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    if payload.module != "mixed":
        validate_module(payload.module)
    return await call_ai_day_plan(payload, db)


@app.post("/api/ai/apply")
def ai_apply(payload: AIApplyIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    created: list[dict] = []
    for raw in payload.items:
        entity_type = raw.get("entity_type") or raw.get("entity")
        try:
            if entity_type == "activity":
                model = ActivityIn.model_validate(raw)
                validate_module(model.module)
                ensure_category(db, model.module, model.category_id)
                data = model.model_dump()
                if model.module == "ardspace":
                    data["category_id"] = None
                item = Activity(**data)
                db.add(item)
                db.flush()
                created.append({"entity_type": "activity", "id": item.id, "title": item.title})
            elif entity_type == "task":
                model = TaskIn.model_validate(raw)
                if not db.get(Project, model.project_id):
                    raise HTTPException(400, f"Project {model.project_id} tidak ditemukan")
                item = Task(**model.model_dump())
                db.add(item)
                db.flush()
                created.append({"entity_type": "task", "id": item.id, "title": item.title})
            elif entity_type == "project":
                model = ProjectIn.model_validate(raw)
                validate_module(model.module)
                ensure_category(db, model.module, model.category_id)
                data = model.model_dump()
                if model.module == "ardspace":
                    data["category_id"] = None
                item = Project(**data)
                db.add(item)
                db.flush()
                created.append({"entity_type": "project", "id": item.id, "title": item.name})
            elif entity_type == "note":
                model = NoteIn.model_validate(raw)
                data = model.model_dump()
                data["slug"] = unique_slug(db, model.slug or model.title)
                item = Note(**data)
                db.add(item)
                db.flush()
                created.append({"entity_type": "note", "id": item.id, "title": item.title})
            else:
                raise HTTPException(400, f"Entity AI tidak didukung: {entity_type}")
        except ValidationError as exc:
            # Bug #5 fix: wrap Pydantic ValidationError menjadi respon 422 yang informatif
            db.rollback()
            raise HTTPException(422, detail=f"Data tidak valid untuk {entity_type}: {exc.errors()[0]['msg']}") from exc
    db.commit()
    return {"ok": True, "created": created}


@app.post("/api/ai/apply-plan")
def ai_apply_plan(payload: AIApplyPlanIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    applied = 0
    created: list[dict] = []
    project_refs: dict[str, int] = {}
    for action in payload.actions:
        action_type = action.get("action")
        try:
            if action_type == "create_project":
                model = ProjectIn.model_validate(action)
                validate_module(model.module)
                ensure_category(db, model.module, model.category_id)
                data = model.model_dump()
                if model.module == "ardspace":
                    data["category_id"] = None
                item = Project(**data)
                db.add(item)
                db.flush()
                if action.get("temp_ref"):
                    project_refs[str(action["temp_ref"])] = item.id
                created.append({"entity_type": "project", "id": item.id, "title": item.name})
            elif action_type == "create_task":
                data = dict(action)
                if not data.get("project_id") and data.get("project_ref"):
                    data["project_id"] = project_refs.get(str(data["project_ref"]))
                if not data.get("project_id") or not db.get(Project, int(data["project_id"])):
                    raise HTTPException(400, f"Project untuk task {data.get('title', '')} tidak ditemukan")
                model = TaskIn.model_validate(data)
                item = Task(**model.model_dump())
                db.add(item)
                db.flush()
                created.append({"entity_type": "task", "id": item.id, "title": item.title})
            elif action_type == "create_activity":
                model = ActivityIn.model_validate(action)
                validate_module(model.module)
                ensure_category(db, model.module, model.category_id)
                data = model.model_dump()
                if model.module == "ardspace":
                    data["category_id"] = None
                item = Activity(**data)
                db.add(item)
                db.flush()
                created.append({"entity_type": "activity", "id": item.id, "title": item.title})
            elif action_type == "suggest_routine":
                continue
            elif action_type != "update_timebox":
                raise HTTPException(400, f"Action tidak didukung: {action_type}")
        except ValidationError as exc:
            # Bug #5 fix: wrap Pydantic ValidationError menjadi respon 422 yang informatif
            db.rollback()
            raise HTTPException(422, detail=f"Data tidak valid untuk action {action_type}: {exc.errors()[0]['msg']}") from exc
    payload.updates.extend([item for item in payload.actions if item.get("action") == "update_timebox"])
    for update in payload.updates:
        entity_type = update.get("entity_type")
        entity_id = int(update.get("id"))
        if entity_type == "task":
            item = db.get(Task, entity_id)
        elif entity_type == "activity":
            item = db.get(Activity, entity_id)
        else:
            raise HTTPException(400, "Plan hanya mendukung task dan activity")
        if not item:
            raise HTTPException(404, f"{entity_type} {entity_id} tidak ditemukan")
        item.timebox_date = date.fromisoformat(update["timebox_date"])
        item.timebox_start = update.get("timebox_start")
        item.timebox_end = update.get("timebox_end")
        if update.get("estimate_minutes") is not None:
            item.estimate_minutes = max(0, int(update.get("estimate_minutes") or 0))
        applied += 1
    db.commit()
    return {"ok": True, "applied": applied, "created": created}


@app.post("/api/tools")
def create_tool(payload: ToolShortcutIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = ToolShortcut(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return serialize_tool(item)


@app.put("/api/tools/{item_id}")
def update_tool(item_id: int, payload: ToolShortcutIn, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(ToolShortcut, item_id)
    if not item:
        raise HTTPException(404, "Tool tidak ditemukan")
    for key, value in payload.model_dump().items():
        setattr(item, key, value)
    db.commit()
    return serialize_tool(item)


@app.delete("/api/tools/{item_id}")
def delete_tool(item_id: int, _auth: AuthContext = Depends(require_csrf), db: Session = Depends(get_db)):
    item = db.get(ToolShortcut, item_id)
    if not item:
        raise HTTPException(404, "Tool tidak ditemukan")
    db.delete(item)
    db.commit()
    return {"ok": True}


@app.get("/api/backup/json")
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
    handle = tempfile.NamedTemporaryFile(prefix="kendali-export-", suffix=".json", delete=False)
    path = Path(handle.name)
    handle.write(json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8"))
    handle.close()
    return FileResponse(path, filename=f"kendali-export-{date.today().isoformat()}.json", background=BackgroundTask(path.unlink, missing_ok=True))


@app.get("/api/backup/full")
def backup_full(_auth: AuthContext = Depends(get_auth_context)):
    temp_dir = Path(tempfile.mkdtemp(prefix="kendali-backup-"))
    db_copy = temp_dir / "kendali.sqlite3"
    with sqlite3.connect(settings.database_path) as source, sqlite3.connect(db_copy) as destination:
        source.backup(destination)
    manifest = {
        "created_at": datetime.now(timezone.utc).replace(tzinfo=None).isoformat(),
        "database": "kendali.sqlite3",
        "uploads": "uploads/",
    }
    (temp_dir / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    upload_source = Path(settings.upload_dir)
    if upload_source.exists():
        shutil.copytree(upload_source, temp_dir / "uploads", dirs_exist_ok=True)
    zip_path = Path(tempfile.mkstemp(prefix="kendali-full-", suffix=".zip")[1])
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in temp_dir.rglob("*"):
            if file.is_file():
                archive.write(file, file.relative_to(temp_dir))
    shutil.rmtree(temp_dir, ignore_errors=True)
    return FileResponse(
        zip_path,
        filename=f"kendali-full-{date.today().isoformat()}.zip",
        background=BackgroundTask(zip_path.unlink, missing_ok=True),
    )
