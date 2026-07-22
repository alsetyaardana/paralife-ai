# Paralife AI

Paralife is a unified personal operating system for structured work and life management. Workspace holds professional projects, tasks, activities, reports, and work assets; Ardspace holds personal projects, activities, routines, notes, and finance while sharing the same backend and domain rules.

The production service is operational at `https://hub.alindra.my.id`. The currently deployed source is `491728e3c2953b4c15e63ee642a51ab7ca2775b3` (deployed 2026-07-14). Repository work completed after that commit is not deployed automatically.

## Architecture

- Web: React 18, TypeScript, React Router, Vite.
- Android: Kotlin and Jetpack Compose for daily execution.
- Backend: FastAPI, SQLAlchemy 2, Pydantic 2, SQLite.
- Security: HttpOnly session cookie, CSRF header on mutations, Argon2 password hashes, trusted-host checks, CSP and other response headers.
- Runtime: one multi-stage Docker image; FastAPI serves the built SPA and API.
- Routing: the tracked Compose file is generic. Production uses a separate untracked Compose override to join the external `proxy-net` network.

Paralife is a single-owner vault, not a multi-tenant service. Multiple login records share the same domain data; do not provision accounts for mutually untrusted users.

## Implemented capabilities

- Workspace and Ardspace projects, tasks, activities, lifecycle statuses, Matrix, Timebox, Overview, unified item lists, and completed-work reports with bulk archive.
- Areas, routines, playbooks, focus sessions, Command Day, Quick Capture, AI-assisted planning, and global search.
- Ardnotes split into Notes (internal, no publish surface) and Blog (publication-oriented, authenticated n8n publish/unpublish) — one shared entity, distinguished by `entry_type`, with an explicit "Jadikan Artikel" conversion from Note to Blog draft. `entry_type` only selects the content family (Notes: `diary`/`journal`/`insight`/`technical`; Blog: `draft_blog`/`public_blog`) — whether an entry is actually published is determined by `status` + `visibility` + `published_at`, not by `entry_type` alone. `draft_blog` with `status=published` is valid and expected (existing production Blog posts use it); `public_blog` is kept for backward compatibility, not as the sole publish indicator. Converting or publishing/unpublishing never changes `entry_type`.
- Work assets, shortcuts, JSON/full backup export, and ArdFinance accounts, transactions, transfers, reimbursements, categories, summary, and CSV/XLSX import.
- Native Android flows for authentication, Today, tasks, planner, routines, focus, capture, search, finance, and more.

Public Notes and public attachment delivery are disabled. `GET /notes` and `GET /notes/{slug}` return `410 Gone`; publishing hands content to configured n8n webhooks instead.

## Workspace and Ardspace item contract

- Workspace and Ardspace use the same Task/Activity domain and API, but every list and relation lookup is scoped by `module`.
- Activity stores its module directly. Task derives its module from its required Project; a Task without a Project is unsupported.
- Task create/update accepts an optional module assertion. Older clients may omit it, while current Web sends it so the backend can reject a cross-module Project selection.
- `GET /api/workspace/items` uses stable database pagination. Filters and `page` are URL-backed; changing a filter resets `page` to 1, while Previous/Next create browser-history entries.
- Archived items are excluded from the default active view, remain stored, and are available with `status=archived`.
- Task and Activity rows open a viewport-sized editor on desktop and a full-screen editor on mobile. Existing-item attachments can be listed, previewed/downloaded, uploaded, and deleted inside that editor. A new item must be saved once to obtain an ID before attachment controls activate.

## Repository layout

- `backend/`: FastAPI application, models, feature routers, tests, Dockerfile, and generic Compose.
- `web/`: React/Vite application and Vitest tests.
- `android/`: native Android client.
- `docs/`: current architecture, security, operations, domain contracts, and historical milestone records.
- `design/`: approved visual references.
- `.agents/`: project rules, skills, and dated patch history.

See [Repository Structure](docs/repository/REPOSITORY_STRUCTURE.md) for the maintained map.

## Local development

Prerequisites: Python 3.13+, Node 22.12+ (or 20.19+), npm, and optionally Docker.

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

## Verification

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

Commands are canonical; dated pass counts belong in `.agents/PATCH_NOTES.md`, not this README.

## Docker

Create a host-only `.env.production` from `.env.production.example`, replace the secret placeholder, then run:

```bash
docker compose -f backend/compose.yaml config
docker compose -f backend/compose.yaml build
docker compose -f backend/compose.yaml up -d
curl -fsS http://127.0.0.1:8380/health
```

The database and uploads use named volumes. `BACKUP_EXPORT_DIR` is mounted at `/app/backups`. Never commit `.env.production`, databases, uploads, or backups, and never use `docker compose down -v` against a valued environment.

Production proxy routing is not part of the generic Compose architecture. The production-only override joins `proxy-net` and must preserve the `paralife-ai` and `app` network aliases. See [Docker Production Guide](docs/deployment/DOCKER_PRODUCTION_GUIDE.md).

## Security and recovery

- Keep `APP_SECRET_KEY` and optional `ENCRYPTION_KEY` stable and private.
- Production requires HTTPS and `COOKIE_SECURE=true`; HSTS is meaningful only over HTTPS.
- Provider keys and webhook URLs are configured through authenticated Settings and stored in SQLite; raw webhook bodies are not returned to clients.
- Use SQLite online backup, verify integrity and hashes, preserve uploads, and retain a rollback image before replacement.
- Restore data only for confirmed corruption or data loss, and preserve the current state first.

See [Security Audit](docs/security/WEB_SECURITY_AUDIT.md), [Backup and Restore](docs/deployment/BACKUP_RESTORE.md), and [Rollback](docs/deployment/ROLLBACK.md).

## Known limitations

- Single-owner/shared-data authorization model; no tenant isolation.
- No offline/PWA mode for Web.
- Task cannot exist without a Project; Activity remains the projectless execution entity.
- Finance reports remain a placeholder route.
- Search aggregates matching entities in application memory before cross-entity sorting; suitable for the current personal dataset, not large multi-tenant scale.

## Documentation map

- [Web Current State](docs/web/CURRENT_STATE.md)
- [Web Architecture](docs/web/WEB_ARCHITECTURE.md)
- [Android Current State](docs/android/CURRENT_STATE.md)
- [Finance API Contract](docs/finance/API_CONTRACT.md)
- [Production Readiness](docs/deployment/PRODUCTION_READINESS.md)
- [Dependency Security](docs/SECURITY_DEPENDENCIES.md)
