# Web Client — Current State

Audit date: 2026-06-29
Branch: feature/android-stabilization (base for feature/web-redesign-prep)
Status: **Single-page monolith — no framework, no build step, no SPA router**

---

## 1. Framework & Language

The Web client is **not a separate Node/React/Vue project**. It is a vanilla JS + Jinja2 server-rendered SPA embedded inside the FastAPI backend.

| Item | Value |
|---|---|
| Language | JavaScript (vanilla, `'use strict'`) |
| Template engine | Jinja2 (server-rendered HTML shell only) |
| CSS | Single static file: `source/app/static/app-v1.2.css` |
| JS | Single static file: `source/app/static/app-v1.2.js` (3 469 lines, ~207 KB) |
| HTTP client | Browser `fetch()` — no axios, no SWR, no react-query |
| Backend | FastAPI (Python), SQLAlchemy, SQLite |
| Date picker | Flatpickr (CDN: `cdn.jsdelivr.net/npm/flatpickr`) |
| Fonts | Plus Jakarta Sans (Google Fonts CDN) |
| Build tooling | **None** — no package.json, no Vite, no Webpack, no TypeScript |

There is no `package.json`, no `tsconfig.json`, no `vite.config.*`, no `node_modules`, no React/Vue/Svelte anywhere in the repository.

---

## 2. Application Shell

File: `source/app/templates/dashboard.html`

The HTML file is one page with:
- A fixed `<aside class="sidebar">` — navigation
- `<main class="main">` with `<section id="content">` — dynamic render target
- `<nav class="mobile-nav">` — bottom bar for mobile
- A single modal root: `#modalRoot`
- A toast wrapper: `#toastWrap`

The page is served at `GET /` (requires session cookie). On load, JS calls `GET /api/bootstrap` to hydrate all state.

Login page: `source/app/templates/login.html` — server-rendered, form POST to `/login`.
Public note page: `source/app/templates/public_note.html` and `public_notes.html` — served at `/notes/{slug}`.

---

## 3. Routing / Sections

There is no URL-based router. Navigation is section-state switching via `state.section`. The sidebar and mobile nav trigger `state.section = <value>; render()`.

### Sidebar sections (desktop nav):

| Section key | Label | Group |
|---|---|---|
| `command` | Command Day | COMMAND |
| `focus` | Focus Timer | COMMAND |
| `areas` | Area & Routine | COMMAND |
| `workspace` | Workspace | WORK |
| `worknowledge` | Worknowledge | WORK |
| `ardspace` | Ardspace | PERSONAL |
| `ardnotes` | Ardnotes | PERSONAL |
| `tools` | Tools | TOOLS |
| `settings` | Settings | SETTINGS |

### Mobile nav sections:
`search`, `capture`, `command`, `ardnotes`, `menu` (opens sidebar)

### Additional sections (not in nav, reachable programmatically):
`backup`, `ai` (referenced in code but no dedicated nav link in current sidebar)

### Sub-views (for `workspace` / `ardspace`):
`overview`, `list`, `matrix`, `timebox`, `report` (workspace only)

---

## 4. State Management

Global mutable singleton: `const state = { ... }` at top of `app-v1.2.js` (line 3–26).

State fields:
- `section` — active nav section
- `view` — sub-view within workspace/ardspace
- `data` — full bootstrap payload (all entities)
- `csrf` — CSRF token from bootstrap
- `selectedNoteId`, `noteMode`, `noteEditingId` — notes UI state
- `aiCaptureResult`, `aiPlanResult` — AI result buffers
- `listSearch`, `listDate`, `listStatus`, `listKind`, `listActivityType` — list filter state
- `assetSearch`, `assetType`, `assetStatus` — asset filter state
- `toolSearch`, `globalSearch` — search state
- `timer` — focus timer (persisted to `localStorage` as `paralife_focus_timer`)
- `deferredExpanded` — UI flag

**There is no reactive system.** Every mutation calls `render()` or a sub-render function manually. All data lives in `state.data` (loaded from bootstrap on init and after every mutating API call via `reload()`).

---

## 5. Auth Flow

### Web (browser session):
- Login: `POST /login` (form post) — sets httpOnly cookie (`paralife_session`)
- Logout: `POST /logout` (form post)
- Session: cookie-based, argon2-hashed token, server-side session table (`auth_sessions`)
- CSRF: token from `GET /api/bootstrap` (`csrf_token`), sent as `X-CSRF-Token` header on all mutating requests
- Rate limiting: 5 failed attempts per 15 min per IP (`login_attempts` table)
- Unauthorized: 401 on API routes → `location.href = '/login'`; on HTML routes → redirect to `/login`

### Mobile/API:
- `POST /api/login` — JSON body, same cookie + CSRF token response
- Cookie: httpOnly, `samesite=lax`, `secure` depends on config

Auth code: `source/app/core/auth.py`

---

## 6. API Usage Pattern

All API calls go through a single `async function api(url, options)` wrapper (line ~112 in app-v1.2.js):
- GET/HEAD: no CSRF header
- Mutating methods: `X-CSRF-Token: state.csrf` header injected automatically
- JSON body auto-detected (non-FormData, non-string → JSON.stringify + Content-Type)
- 401 response → redirect to `/login`
- Error: throws with `payload.detail` or HTTP status message

There is no client-side caching layer. Every `reload()` refetches the entire bootstrap payload.

---

## 7. Render Architecture

One `render()` function dispatches to per-section render functions:

| Function | Section |
|---|---|
| `renderCommandDay()` | command |
| `renderFocusTimer()` | focus |
| `renderAreas()` | areas |
| `renderOverview()` / `renderList()` / `renderMatrix()` / `renderTimebox()` / `renderReporting()` | workspace / ardspace |
| `renderGlobalSearch()` | search |
| `renderQuickCapture()` | capture |
| `renderNotes()` | ardnotes |
| `renderWorknowledge()` | worknowledge |
| `renderTools()` | tools |
| `renderAI()` | ai (legacy block) |
| `renderSettings()` | settings |
| `renderBackup()` | backup |

All render functions write directly to `$('#content').innerHTML` using template literals. No virtual DOM, no component system.

---

## 8. Backend Structure (FastAPI)

Entry point: `source/app/main.py`

| Layer | Location |
|---|---|
| App bootstrap | `source/app/main.py` |
| Models (SQLAlchemy) | `source/app/models.py` |
| Schemas (Pydantic) | `source/app/core/schemas.py` |
| Serializers | `source/app/core/serializers.py` |
| Auth | `source/app/core/auth.py` |
| Config | `source/app/core/config.py` |
| DB | `source/app/core/database.py` |
| Migrations | `source/app/core/migrations.py` (lightweight ALTER TABLE, no Alembic) |
| Features | `source/app/features/{feature}/router.py` |

Database: SQLite (`source/data/paralife-ai.db`). No Alembic. Schema evolved via `ensure_lightweight_migrations()` (ALTER TABLE column additions).

---

## 9. Test Coverage

Test files in `source/tests/`:

| File | Coverage |
|---|---|
| `test_auth.py` | Login, rate limiting, session |
| `test_workspace.py` | Category, Project, Task, Activity CRUD |
| `test_routines.py` | Routine/RoutineLog CRUD |
| `test_search.py` | Search endpoint |
| `test_focus.py` | FocusSession CRUD |
| `test_backup.py` | JSON and full backup |
| `test_capture.py` | AI capture endpoint |
| `test_ai_apply.py` | AI apply endpoint |
| `test_planner.py` | Day planner endpoint |
| `test_m3_backend_foundation.py` | Foundation regression tests |

**No tests exist for:**
- `ardfinance` (router is stub only)
- Notes/NoteCategory
- Work assets / attachments
- Tools
- Files/media

---

## 10. Known Issues & Limitations

1. **No SPA router** — browser back/forward buttons do not navigate sections. URL does not change on section switch. Deep linking is impossible.
2. **Monolithic JS file** — 3 469 lines, single file, no modules, no code splitting. Difficult to maintain at scale.
3. **Full reload on every mutation** — `reload()` refetches the entire bootstrap payload after every create/update/delete. At scale this is wasteful.
4. **No TypeScript** — no compile-time type safety anywhere in the client.
5. **No build pipeline** — CSS/JS not minified in development; cache busting is manual (`?v=v1.2`).
6. **No client-side routing** — the `settings` section contains a full AI config form that duplicates the `ai` section. The `renderAI()` function (legacy block) and `renderSettings()` AI config block are nearly identical — dual maintenance risk.
7. **No Finance UI** — `ardfinance` router is a stub (`# TODO`). There is no Finance section in the sidebar or JS.
8. **Mobile design is secondary** — the sidebar requires the "More" menu button to access most sections. Mobile bottom nav only covers: Search, Capture, Today, Ardnotes, Menu.
9. **No offline/PWA support.**
10. **Global state is shared** — no per-user isolation at the client level (single-user application by design, but worth noting for multi-tab usage).
