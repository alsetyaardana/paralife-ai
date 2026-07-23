# 🧠 Paralife AI

[![Status](https://img.shields.io/badge/status-active-brightgreen)](#-whats-implemented)
[![Backend](https://img.shields.io/badge/backend-FastAPI-009485)](backend)
[![Web](https://img.shields.io/badge/web-React%20%2B%20Vite-61DAFB)](web)
[![Android](https://img.shields.io/badge/android-Kotlin%20%2B%20Compose-3DDC84)](android)
[![License](https://img.shields.io/badge/license-AGPL--3.0-purple)](LICENSE)

**Rigid structure. Fluid execution.**

Paralife is a unified personal operating system for structured work and life management — one shared backend and domain model powering two connected but distinguishable worlds:

- 💼 **Workspace** — professional projects, tasks, activities, reports, and work assets.
- 🌱 **Ardspace** — personal projects, activities, routines, notes, and finance.

> ℹ️ Paralife is a **single-owner vault**, not a multi-tenant service. Multiple login records share the same domain data — don't provision accounts for mutually untrusted users.

---

## 🏗️ Architecture

| Layer | Stack |
|---|---|
| 🌐 Web | React 18, TypeScript, React Router, Vite |
| 📱 Android | Kotlin + Jetpack Compose (daily execution client) |
| ⚙️ Backend | FastAPI, SQLAlchemy 2, Pydantic 2, SQLite |
| 🔐 Security | HttpOnly session cookies, CSRF header on mutations, Argon2 password hashes, trusted-host checks, CSP + security headers |
| 🐳 Runtime | Single multi-stage Docker image — FastAPI serves the built SPA and API |
| 🔀 Routing | Tracked Compose is generic; production joins an external `proxy-net` network via a separate, untracked operational Compose file |

---

## ✨ What's implemented

- 🗂️ **Workspace & Ardspace** — projects, tasks, activities, lifecycle statuses, Matrix (Eisenhower), Timebox, Overview, unified item lists, and completed-work reports with bulk archive.
- 🧭 **Areas, Routines, Playbooks, Focus sessions, Command Day, Quick Capture** — plus AI-assisted planning and global search.
- 📝 **Ardnotes** — one shared entity split into **Notes** (internal, diary/journal/insight/technical, no publish surface) and **Blog** (draft/public), with an explicit *"Jadikan Artikel"* Note → Blog conversion. Publishing commits directly to a GitHub Pages repo via the GitHub Contents API — no third-party automation service in the loop. `entry_type` only selects the content family; whether an entry is actually published is driven by `status` + `visibility` + `published_at`, and converting/publishing/unpublishing never changes `entry_type`.
- 🔗 **Work assets, shortcuts, JSON/full backup export.**
- 📱 **Native Android** — authentication, Today, tasks, planner, routines, focus, capture, search, and more.

> 🚧 Public Notes pages are intentionally disabled — `GET /notes` and `GET /notes/{slug}` return `410 Gone`.

### 🚧 Still under active development

These modules exist and are usable, but are evolving and shouldn't be treated as finished:

- 💰 **Ardfinance** — accounts, transactions, transfers, reimbursements, categories, and CSV/XLSX import work; **reports remain a placeholder route.**
- 🤖 **AI features** — AI-assisted planning/capture is present but still maturing; expect rough edges and scope changes.
- 🔧 **Tools** — shortcuts/utilities module is early-stage.

---

## 🗂️ Workspace & Ardspace item contract

- Workspace and Ardspace share the same Task/Activity domain and API, but every list and relation lookup is scoped by `module`.
- Activity stores its module directly. Task derives its module from its required Project — a Task without a Project is unsupported.
- Task create/update accepts an optional module assertion; current Web sends it so the backend can reject a cross-module Project selection.
- `GET /api/workspace/items` uses stable database pagination — filters and `page` are URL-backed, changing a filter resets `page` to 1, and Previous/Next create browser-history entries.
- Archived items are excluded from the default active view, remain stored, and are available with `status=archived`.
- Task/Activity rows open a viewport-sized editor on desktop and a full-screen editor on mobile, with attachment list/preview/download/upload/delete once the item has an ID.

---

## 📁 Repository layout

```
backend/    FastAPI app, models, feature routers, tests, Dockerfile, generic Compose
web/        React/Vite application and Vitest tests
android/    Native Android client
docs/       Architecture, security, operations, domain contracts, milestone records
design/     Approved visual references
```

See [Repository Structure](docs/repository/REPOSITORY_STRUCTURE.md) for the maintained map.

---

## 🚀 Local development

**Prerequisites:** Python 3.13+, Node 22.12+ (or 20.19+), npm, and optionally Docker.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements-dev.txt
Copy-Item backend\.env.example backend\.env

Set-Location web
npm ci
npm run build
npm run dev
```

In a second terminal:

```powershell
Set-Location backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

The Vite dev server proxies `/api`, `/login`, and `/logout` to `127.0.0.1:8000`. The production build is generated under the gitignored `backend/app/static/web-app/` directory.

---

## ✅ Verification

```powershell
Set-Location backend
$env:APP_SECRET_KEY = 'replace-with-a-disposable-test-secret-at-least-32-chars'
python -m pytest tests -q
python -m compileall app tests
python -m pip check
pip-audit -r requirements.txt

Set-Location ..\web
npm ci
npm run lint
npm run typecheck
npm run test -- --run
npm run build
npm audit --omit=dev
```

Commands above are canonical; dated pass counts belong in [docs/repository/PATCH_NOTES.md](docs/repository/PATCH_NOTES.md), not this README.

---

## 🐳 Docker

Create a host-only `.env.production` from `.env.production.example`, replace every placeholder, then:

```bash
docker compose -f backend/compose.yaml config
docker compose -f backend/compose.yaml build
docker compose -f backend/compose.yaml up -d
curl -fsS http://127.0.0.1:8380/health
```

The database and uploads use named volumes. `BACKUP_EXPORT_DIR` is mounted at `/app/backups`. **Never** commit `.env.production`, databases, uploads, or backups, and never run `docker compose down -v` against a valued environment.

Production deploys use an image-based method (build on a dev machine, transfer, load on the server) rather than building on the VPS, and production proxy routing (joining the `proxy-net` network) is not part of the generic Compose architecture above — see [Deployment, Backup, and Rollback](docs/deployment/DEPLOYMENT.md) for the full process.

---

## 🔒 Security & recovery

- Keep `APP_SECRET_KEY` and optional `ENCRYPTION_KEY` stable and private.
- Production requires HTTPS and `COOKIE_SECURE=true`; HSTS is meaningful only over HTTPS.
- Blog publishing uses a fine-grained GitHub PAT (`GITHUB_TOKEN`), scoped to Contents read/write on the target Pages repo only.
- Use SQLite online backup, verify integrity and hashes, preserve uploads, and retain a rollback image before any production replacement.
- Restore data only for confirmed corruption or data loss, and preserve the current state first.

See [Security Audit](docs/security/WEB_SECURITY_AUDIT.md) and [Deployment, Backup, and Rollback](docs/deployment/DEPLOYMENT.md).

---

## ⚠️ Known limitations

- 🔐 Single-owner/shared-data authorization model — no tenant isolation.
- 📴 No offline/PWA mode for Web.
- 🔗 Task cannot exist without a Project; Activity remains the projectless execution entity.
- 💰 Finance reports remain a placeholder route (see [🚧 Still under active development](#-still-under-active-development)).
- 🔍 Search aggregates matching entities in application memory before cross-entity sorting — fine for the current personal dataset, not built for large multi-tenant scale.

---

## 📚 Documentation map

| Doc | What's in it |
|---|---|
| [Web Current State](docs/web/CURRENT_STATE.md) | Frontend module status |
| [Web Architecture](docs/web/WEB_ARCHITECTURE.md) | Frontend architecture |
| [Android Current State](docs/android/CURRENT_STATE.md) | Android client status |
| [Finance API Contract](docs/finance/API_CONTRACT.md) | Ardfinance API shape |
| [Deployment, Backup, and Rollback](docs/deployment/DEPLOYMENT.md) | Fresh install, routine update, backup/restore, and rollback process |
| [Dependency Security](docs/security/SECURITY_DEPENDENCIES.md) | Dependency audit posture |
