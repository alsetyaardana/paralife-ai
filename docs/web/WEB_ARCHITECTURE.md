# Web Architecture

Audit date: 2026-06-29
Branch: feature/android-stabilization (base for feature/web-redesign-prep)

---

> **SUPERSEDED (2026-07-14, updated 2026-07-14 React-only closure):** This document describes the
> pre-migration vanilla-JS architecture (`app-v1.2.js` as the entire frontend, `GET /` rendering
> `dashboard.html`). That architecture has been fully replaced by the React 18 + Vite SPA — see
> `docs/web/CURRENT_STATE.md` for the current routing, API layer, and build. `dashboard.html` and
> `app-v1.2.js` were dead code and were removed in an earlier pass. As of the React-only closure
> pass, **all remaining Jinja rendering has also been removed**: `app-v1.2.css`,
> `login.html`, `public_notes.html`, and `public_note.html` are all deleted; login is now a React
> route (`/login`) and Public Notes are no longer rendered by Paralife (see
> `docs/security/WEB_SECURITY_AUDIT.md` §9). React/Vite is now the only active Web UI
> implementation. This file is retained only as a historical record of the pre-React
> implementation; do not treat anything below as current.

---

## 1. Overview

Paralife Web is a **single-page application served by the FastAPI backend**. There is no separate frontend server, no npm project, and no build pipeline. The entire frontend is two static files: `app-v1.2.css` and `app-v1.2.js`, both hand-authored vanilla JS/CSS, served via FastAPI's `StaticFiles` mount.

```
Browser
  │
  ├── GET /           → Jinja2 renders dashboard.html (HTML shell)
  ├── GET /static/app-v1.2.css
  ├── GET /static/app-v1.2.js   ← entire application logic
  │
  └── GET /api/bootstrap        ← hydrates all state on load
      POST|PUT|DELETE /api/*    ← all mutations
```

---

## 2. Server Layer

File: `backend/app/main.py`

### Framework
- FastAPI 0.115.12 (ASGI)
- Uvicorn (ASGI server)
- SQLAlchemy 2.0 ORM (sync sessions)
- SQLite (single file: `backend/data/paralife-ai.db`)
- Pydantic v2 for request validation
- argon2-cffi for password hashing
- Jinja2 for HTML template rendering

### Middleware
- `TrustedHostMiddleware` — allowed hosts from config
- Security headers middleware (custom): X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, Content-Security-Policy

### Lifespan (startup)
- `Base.metadata.create_all(bind=engine)` — creates all tables
- `ensure_lightweight_migrations()` — applies ALTER TABLE column additions
- Seeds default Categories, NoteCategories, and AISettings rows if empty

---

## 3. Feature Router Structure

Each feature is a FastAPI `APIRouter` registered in `main.py`. All routers use the same `get_db` dependency (SQLAlchemy `Session`).

```
backend/app/
├── main.py                    ← app factory, HTML routes, /api/bootstrap, /api/login
├── models.py                  ← all SQLAlchemy models
├── core/
│   ├── auth.py                ← cookie session, CSRF, rate limiting
│   ├── config.py              ← pydantic-settings config
│   ├── database.py            ← engine, SessionLocal, get_db
│   ├── dates.py               ← business_today, utcnow, parse_business_date
│   ├── helpers.py             ← shared utilities (slugify, validate_module, etc.)
│   ├── migrations.py          ← lightweight ALTER TABLE migrations
│   ├── schemas.py             ← Pydantic input schemas (In models)
│   └── serializers.py         ← dict serialization for API responses
└── features/
    ├── workspace/router.py    ← Category, Project, Task, Activity CRUD
    ├── ardspace/router.py     ← Area, Routine, RoutineLog, Playbook CRUD
    ├── command_day/router.py  ← Command day query, timebox patch, workspace/ardspace read
    ├── notes/router.py        ← Note, NoteCategory CRUD + publish
    ├── search/router.py       ← Global search
    ├── focus/router.py        ← FocusSession CRUD
    ├── ai/router.py           ← AI settings, capture, plan, apply
    ├── tools/router.py        ← ToolShortcut CRUD
    ├── files/router.py        ← Attachment + WorkAsset CRUD + media serving
    ├── backup/router.py       ← JSON export, full ZIP backup
    └── ardfinance/router.py   ← STUB (no endpoints implemented)
```

---

## 4. Data Model (Domain Entities)

File: `backend/app/models.py`

### Auth
| Model | Table | Key Fields |
|---|---|---|
| `User` | `users` | id, username, password_hash, is_active |
| `AuthSession` | `auth_sessions` | token_hash (PK), user_id, csrf_token, expires_at |
| `LoginAttempt` | `login_attempts` | id, ip_address, attempted_at, successful |

### Workspace / Ardspace
| Model | Table | Key Fields |
|---|---|---|
| `Category` | `categories` | id, module, name, color, sort_order |
| `Project` | `projects` | id, module, category_id, name, description, deadline, status, sort_order |
| `Task` | `tasks` | id, project_id, activity_type, title, quadrant, status, progress, timebox_date/start/end, estimate/actual_minutes |
| `Activity` | `activities` | id, module, category_id, activity_type, title, quadrant, status, timebox_date/start/end, estimate/actual_minutes |
| `Area` | `areas` | id, module, name, purpose, color, status, sort_order |
| `Routine` | `routines` | id, area_id, module, title, cadence, days, time_window, estimate_minutes, checklist |
| `RoutineLog` | `routine_logs` | id, routine_id, done_date (unique per routine+date) |
| `Playbook` | `playbooks` | id, area_id, module, title, purpose, trigger_context, checklist |

### Notes / Knowledge
| Model | Table | Key Fields |
|---|---|---|
| `NoteCategory` | `note_categories` | id, name, color |
| `Note` | `notes` | id, category_id, entry_type, title, slug (unique), content, status, visibility, note_date |
| `WorkAsset` | `work_assets` | id, title, asset_type, category, tags, related_module, related_project_id, stored_name, mime_type |
| `Attachment` | `attachments` | id (UUID), entity_type, entity_id, original_name, stored_name, mime_type, file_size |

### Other
| Model | Table | Key Fields |
|---|---|---|
| `ToolShortcut` | `tool_shortcuts` | id, title, icon, url, sort_order |
| `FocusSession` | `focus_sessions` | id, entity_type, entity_id, started_at, ended_at, duration_seconds |
| `AISettings` | `ai_settings` | id=1 (singleton), encrypted keys, webhook URLs, ai_capture_mode |

**Finance models: none.** No `ardfinance` models exist in `models.py`.

---

## 5. API Layer

### Bootstrap (read-all)
`GET /api/bootstrap` — returns full application state in one call:
- csrf_token, user
- categories, projects (with tasks embedded), activities
- areas, routines, playbooks, routine_logs (last 45 days)
- note_categories, notes
- work_assets, tools
- ai settings

This is the primary data loading mechanism. Android and Web both use it.

### Endpoint Map

| Prefix | Router | Auth |
|---|---|---|
| `/api/categories`, `/api/projects`, `/api/tasks`, `/api/activities` | workspace | CSRF required for mutations |
| `/api/areas`, `/api/routines`, `/api/playbooks` | ardspace | CSRF required for mutations |
| `/api/command-day`, `/api/workspace/*`, `/api/ardspace/*`, `/api/timeboxes` | command_day | GET only |
| `/api/notes`, `/api/note-categories` | notes | CSRF required for mutations |
| `/api/search` | search | GET, auth cookie |
| `/api/focus/sessions` | focus | CSRF required for mutations |
| `/api/ai/*` | ai | CSRF required for mutations |
| `/api/tools` | tools | CSRF required |
| `/api/attachments`, `/api/work-assets`, `/media/*` | files | CSRF required for mutations |
| `/api/backup/*` | backup | GET, auth cookie |
| `/api/ardfinance/*` | ardfinance | **STUB — no endpoints** |

### Authentication Mechanism
- Cookie-based sessions (httpOnly, samesite=lax)
- Token hashed with SHA-256 before storage (`auth_sessions.token_hash` is PK)
- CSRF token injected into bootstrap response, required as `X-CSRF-Token` on all mutations
- Unauthorized: 401 JSON or redirect to `/login` for HTML routes

---

## 6. Client-Side Architecture

### Module structure (none)
The entire application is one file. There are no ES modules, no imports/exports. All functions and constants are globals.

### Constants
- `QUADS` — Eisenhower quadrant labels (Q1–Q4)
- `ACTIVITY_TYPES` — activity type display names
- `STATUS` — status display labels
- `DAY_OPTIONS` — weekday options for routine cadence

### Utility functions
- `api(url, options)` — fetch wrapper with CSRF and error handling
- `toast(message, type)` — toast notification
- `modal(title, html)` — modal open with Flatpickr auto-init
- `closeModal()` — close modal, clear body
- `reload()` — refetch bootstrap + re-render
- Formatting: `fmtDate`, `fmtBytes`, `fmtMinutes`, `timeRangeLabel`, `esc`, `dateISO`

### Data flow
```
Page load
  → fetch /api/bootstrap
  → state.data = payload
  → state.csrf = payload.csrf_token
  → render()
    → renderContent() dispatches to section renderer
      → section renderer writes HTML to #content
        → event listeners on #content handle user actions
          → api() call
            → on success: reload() or partial re-render
```

### Event handling
- Single delegated `click` listener on `document`
- Single delegated `change` listener on `document`
- Pattern: `e.target.closest('[data-action="..."]')` to find handler
- All modal-opening patterns use `data-action` attributes

### Local storage
- `paralife_focus_timer` — persisted timer state (running, startedAt, elapsed, type, id)
- `paralife_mode` — theme preference (light/dark)

---

## 7. Component Hierarchy (Conceptual)

Since there is no component framework, the "hierarchy" is:

```
App shell (dashboard.html)
├── Sidebar (static HTML, sections triggered by data-section)
├── Mobile nav (static HTML, sections triggered by data-mobile-section)
├── Topbar
│   ├── Page title/subtitle (updated by render())
│   └── Top actions (per-section buttons)
├── Tabs nav (workspace/ardspace sub-view tabs)
├── Content area (#content)
│   ├── CommandDay view
│   ├── FocusTimer view
│   ├── Areas view (areas + routines + playbooks)
│   ├── Workspace view (overview / list / matrix / timebox / report)
│   ├── Ardspace view (overview / list / matrix / timebox)
│   ├── GlobalSearch view
│   ├── QuickCapture view
│   ├── Ardnotes view (sidebar note list + editor)
│   ├── Worknowledge view (asset grid)
│   ├── Tools view
│   ├── Settings view (AI config + logout)
│   ├── Backup view
│   └── (AI view — legacy, partially merged into Settings)
├── Modal root (#modalRoot)
│   └── Dynamic modal content (entity forms, file pickers, etc.)
└── Toast wrap (#toastWrap)
```

---

## 8. CSS / Theming

File: `backend/app/static/app-v1.2.css`

- CSS custom properties (`--variable`) for all colors and surfaces
- `data-theme` attribute on `<html>` controls theme scope: `workspace`, `ardspace`, `ardnotes`, `ai`
- `data-mode` attribute on `<html>` controls light/dark
- Theme changes on section switch (line 333 in app-v1.2.js)

---

## 9. Dependency Map

### Runtime (CDN, no local copy)
- Flatpickr (date/time picker): `cdn.jsdelivr.net/npm/flatpickr`
- Plus Jakarta Sans (font): `fonts.googleapis.com`

### Backend Python (backend/requirements.txt)
- Python runtime: 3.13.14 via `backend/Dockerfile` (`python:3.13.14-slim`)
- FastAPI 0.115.12
- Uvicorn 0.34.3
- SQLAlchemy 2.0.41
- Jinja2 3.1.6
- python-multipart 0.0.20 (file upload)
- argon2-cffi 25.1.0 (password hashing)
- pydantic-settings 2.9.1
- httpx 0.28.1 (AI service calls)
- cryptography 46.0.7 (key encryption)
- markdown-it-py 3.0.0 (Markdown rendering)

Development/test dependencies are isolated in `backend/requirements-dev.txt`.

---

## 10. Known Architecture Risks

| Risk | Impact |
|---|---|
| All state in one bootstrap call | Performance degrades as data grows; partial updates impossible without refetch |
| 3 469-line single JS file | Difficult to split concerns, test, or extend for Finance/redesign |
| No TypeScript | Regressions from API contract changes are silent until runtime |
| SQLite single file | Concurrent writes limited; not suitable for multi-user deployment; WAL files present in repo gitignore risk |
| No Alembic | Migrations are ALTER TABLE only; column removal, rename, index changes require manual intervention |
| ardfinance router stub | Finance domain has no model, no endpoint, no client code at all |
| Duplicate AI settings UI | `renderAI()` and AI section of `renderSettings()` are near-duplicates — one is legacy, one is current; unclear which is canonical |
