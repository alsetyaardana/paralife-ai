from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path

from fastapi import Depends, FastAPI, Form, HTTPException, Request
from pydantic import BaseModel
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .core.auth import (
    AuthContext, client_ip, create_session, destroy_session,
    get_auth_context, login_is_rate_limited, record_login_attempt, verify_password,
)
from .core.config import get_settings
from .core.dates import business_today
from .core.database import Base, SessionLocal, engine, get_db
from .core.helpers import ai_settings_row
from .core.migrations import ensure_lightweight_migrations
from .core.serializers import (
    serialize_activity, serialize_area, serialize_category, serialize_note,
    serialize_note_category, serialize_playbook, serialize_project,
    serialize_routine, serialize_routine_log, serialize_tool, serialize_work_asset,
)
from .models import (
    AISettings, Activity, Area, Category, Note, NoteCategory,
    Playbook, Project, Routine, RoutineLog, ToolShortcut, User, WorkAsset,
)

from .features.ai.router import router as ai_router
from .features.ardfinance.router import router as ardfinance_router
from .features.ardspace.router import router as ardspace_router
from .features.backup.router import router as backup_router
from .features.command_day.router import router as command_day_router
from .features.files.router import router as files_router
from .features.focus.router import router as focus_router
from .features.search.router import router as search_router
from .features.notes.router import router as notes_router
from .features.tools.router import router as tools_router
from .features.workspace.router import router as workspace_router

settings = get_settings()
BASE_DIR = Path(__file__).resolve().parent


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


_WEB_APP_DIR = BASE_DIR / "static" / "web-app"
_WEB_APP_INDEX = _WEB_APP_DIR / "index.html"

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
        "script-src 'self' https://static.cloudflareinsights.com; "
        "frame-src 'self'; connect-src 'self' https://cloudflareinsights.com; "
        "object-src 'none'; base-uri 'self'; form-action 'self'"
    )
    if settings.app_env == "production":
        response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    if exc.status_code == 401 and not request.url.path.startswith("/api/") and request.url.path not in {"/login"}:
        return RedirectResponse("/login", status_code=303)
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)


def current_auth_or_none(request: Request, db: Session) -> AuthContext | None:
    try:
        return get_auth_context(request, db)
    except HTTPException:
        return None


@app.get("/health")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    if not _WEB_APP_INDEX.exists():
        raise HTTPException(status_code=503, detail="static web app is not built")
    return {"status": "ok", "database": "ok", "static": "ok"}


@app.get("/login", response_class=HTMLResponse)
def login_page(request: Request, db: Session = Depends(get_db)):
    if current_auth_or_none(request, db):
        return RedirectResponse("/app", status_code=303)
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
    response = RedirectResponse("/app", status_code=303)
    response.set_cookie(
        settings.cookie_name,
        token,
        max_age=settings.session_days * 86400,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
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
def dashboard():
    # Legacy Jinja dashboard is retired; keep templates/static assets for temporary login and public notes compatibility.
    return RedirectResponse("/app", status_code=303)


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
        .where(RoutineLog.done_date >= business_today() - timedelta(days=45))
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
            "capture_webhook_url": getattr(ai, "capture_webhook_url", ""),
            "plan_webhook_url": getattr(ai, "plan_webhook_url", ""),
            "publish_content_webhook_url": getattr(ai, "publish_content_webhook_url", ""),
            "publish_image_webhook_url": getattr(ai, "publish_image_webhook_url", ""),
            "token_configured": bool(getattr(ai, "encrypted_bearer_token", "")),
            "deepseek_configured": bool(getattr(ai, "encrypted_deepseek_key", "") or getattr(settings, "deepseek_api_key", "")),
            "ai_capture_mode": getattr(ai, "ai_capture_mode", ""),
            "deepseek_model": getattr(settings, "deepseek_model", ""),
            "calendar_enabled": getattr(ai, "calendar_enabled", False),
        },
        "settings": {"timezone": settings.timezone, "max_upload_bytes": settings.max_upload_bytes},
    }

class _LoginPayload(BaseModel):
    username: str
    password: str


@app.post("/api/login")
def api_login(payload: _LoginPayload, request: Request, db: Session = Depends(get_db)):
    ip = client_ip(request)
    if login_is_rate_limited(db, ip):
        raise HTTPException(status_code=429, detail="Terlalu banyak percobaan.")
    user = db.scalar(select(User).where(User.username == payload.username))
    ok = bool(user and user.is_active and verify_password(payload.password, user.password_hash))
    record_login_attempt(db, ip, ok)
    if not ok:
        raise HTTPException(status_code=401, detail="Username atau password salah.")
    token, session = create_session(db, user, request)
    response = JSONResponse({
        "csrf_token": session.csrf_token,
        "user": {"id": user.id, "username": user.username},
    })
    response.set_cookie(
        settings.cookie_name,
        token,
        max_age=settings.session_days * 86400,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=settings.cookie_samesite,
        path="/",
    )
    return response


@app.post("/api/logout")
def api_logout(request: Request, db: Session = Depends(get_db)):
    destroy_session(db, request.cookies.get(settings.cookie_name))
    response = JSONResponse({"ok": True})
    response.delete_cookie(settings.cookie_name, path="/")
    return response


def _serve_spa(request: Request, db: Session) -> HTMLResponse | FileResponse | RedirectResponse:
    auth = current_auth_or_none(request, db)
    if not auth:
        return RedirectResponse("/login", status_code=303)
    if not _WEB_APP_INDEX.exists():
        return HTMLResponse(
            "<h2>React frontend not built.</h2>"
            "<p>Run <code>cd web &amp;&amp; npm run build</code> first.</p>",
            status_code=503,
        )
    return FileResponse(_WEB_APP_INDEX)


@app.get("/app", include_in_schema=False)
def serve_web_app_root(request: Request, db: Session = Depends(get_db)):
    return _serve_spa(request, db)


@app.get("/app/{path:path}", include_in_schema=False)
def serve_web_app(path: str, request: Request, db: Session = Depends(get_db)):
    return _serve_spa(request, db)


app.include_router(search_router)
app.include_router(tools_router)
app.include_router(backup_router)
app.include_router(command_day_router)
app.include_router(workspace_router)
app.include_router(ardspace_router)
app.include_router(ardfinance_router)
app.include_router(focus_router)
app.include_router(notes_router)
app.include_router(files_router)
app.include_router(ai_router)
