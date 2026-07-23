# Web Frontend Milestones (Historical)

> **Not an operating guide.** These are point-in-time milestone records from the React frontend
> migration, retained as a historical index only. Their original commands, temporary file layouts,
> and limitations have been retired. Use the maintained documents instead:
>
> - [Current web state](CURRENT_STATE.md)
> - [Web architecture](WEB_ARCHITECTURE.md)
> - [Repository structure](../repository/REPOSITORY_STRUCTURE.md)
> - [Backend operating guide](../../backend/README.md)
> - [Security audit](../security/WEB_SECURITY_AUDIT.md)

## M15 — React Frontend Foundation

Created: 2026-06-29 · Branch: `feature/web-redesign-prep` · Status at completion: BUILD VERIFIED · AUTOMATED TESTED

M15 introduced the React, Vite, and TypeScript application under `/app`. At that time it
intentionally coexisted with a Jinja/vanilla-JavaScript interface and used temporary placeholder
screens and fixture-backed Finance UI. Those transitional files and routes are no longer part of
the repository — the current application is React-only, Finance uses the backend API, and public
Notes delivery is disabled in favor of authenticated publishing (originally via n8n webhook, since
replaced by a native GitHub Contents API publish).

Historical outcomes preserved from M15:
- React Router and the authenticated `/app` shell were established.
- The typed API client adopted cookie credentials, CSRF headers, and explicit unauthorized
  handling.
- Shared components and design tokens created the frontend foundation.
- Vite output was integrated with FastAPI static delivery.
- Temporary fixture and placeholder code was explicitly designed to be removed after real modules
  and API adapters became available; that cleanup is now complete.

## M20 — Supporting Modules React Migration

Completed: 2026-06-30 · Branch: `feature/web-redesign-prep` · Commit: `b8b641b`

Migrated six remaining supporting modules from legacy Web to React: Ardnotes, Worknowledge, Tools,
Settings, Quick Capture, Backup/Export.

**Backend additions at the time:**

| Endpoint | Notes |
|---|---|
| `GET /api/notes` | List notes, filters: entry_type, status, visibility, category_id, q (search) |
| `GET /api/notes/{id}` | Note detail with attachments (preview/download URLs absolute via request base_url) |
| `GET /api/work-assets` | List assets, filters: asset_type, status, related_module, q |
| `GET /api/work-assets/{id}` | Asset detail |
| `GET /api/tools` | List tool shortcuts ordered by sort_order, id |

**Frontend API clients introduced:** `api/notes.ts`, `api/worknowledge.ts`, `api/tools.ts`,
`api/settings.ts`, `api/capture.ts`.

**Frontend pages introduced:**
- Ardnotes (`/app/ardnotes`) — `ArdnotesLayout`, `NoteList`, `NoteNew`, `NoteDetail`, `NoteForm`.
- Worknowledge (`/app/worknowledge`) — `WorkknowledgePage`, `WorkAssetDetail`.
- Tools (`/app/tools`) — `ToolsPage` (card grid, URL validation, safe `window.open`).
- Settings (`/app/settings`) — `SettingsPage` (AI mode selector, masked key fields, test AI
  connection).
- Backup (`/app/backup`) — `BackupPage` (JSON export and full ZIP backup via blob download).
- Quick Capture — modal overlay, 5 phases (input → loading → result → applying → done/error),
  delegates to `/api/ai/capture` + `/api/ai/apply`.

**Security notes at the time:** API keys never displayed decrypted; Tools URL validation enforced
`https:`/`http:`; Worknowledge file paths not exposed to UI; Quick Capture delegated entirely to
existing AI endpoints rather than inventing new behavior.

**Verification at completion:** TypeScript 0 errors, ESLint 0 errors (22 pre-existing warnings),
Vite production build passed (418 KB JS, 77 KB CSS), 176/176 pytest passed. Not verified at the
time (required a running server + browser): Ardnotes publish/unpublish, Quick Capture AI flow,
Worknowledge file upload, backup download content validity.

**Known limitations at the time:** `notesApi.listCategories()` relied on `/api/bootstrap` (no
dedicated `GET /api/note-categories` endpoint existed yet); Ardnotes had no attachment upload UI;
Worknowledge couldn't replace a file for an existing asset; Quick Capture only supported
task/activity/project/note entity types.
