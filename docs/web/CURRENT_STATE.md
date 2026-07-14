# Web Client - Current State

Last verified: 2026-07-14 final repository inspection.

Status: React/Vite is the only active Web UI. Login is React, the backend has no Jinja dependency or templates, `/notes` returns 410, and authenticated API routes are the only application data surface.

## Active workflows

- Login, safe protected deep links, logout, bootstrap, and session-expiry handling.
- Dashboard/Command Day and Quick Capture.
- Workspace and Ardspace Overview, Projects, unified Task & Activity, Matrix, Timebox, and Report/bulk archive.
- Task/Activity lifecycle: `todo`, `pending`, `doing`, `deferred`, `done`, `archived`, with `completed_at` preserved through archive.
- Areas, Routines, Playbooks, Focus, Search, Ardnotes, Workknowledge, Tools, Settings, Backup, and ArdFinance.
- Task/Activity forms support duplicate-submit protection, Save, Save & Close, recoverable errors, and unsaved-change confirmation.
- Relation comboboxes load paginated options on demand and support clearing where the domain permits it.
- Search includes completed and archived items by default; its toggles are independent and URL-backed.

## Security boundary

- All application data APIs require a session; mutations require CSRF.
- Public Notes and public attachment delivery are absent.
- n8n publishing is authenticated and CSRF protected; provider/webhook secrets are not returned to the UI, logs exclude response bodies, and client errors use sanitized messages.
- This is a single-owner vault. Domain rows are not scoped by user id, so accounts are not tenant boundaries.

## Verified source map

- Routing: `web/src/App.tsx`.
- Session: `web/src/session/SessionContext.tsx`, `web/src/session/safeRedirect.ts`.
- API client: `web/src/api/client.ts`.
- Workspace/Ardspace: `web/src/pages/workspace/`.
- ArdFinance: `web/src/pages/finance/`.
- Ardnotes: `web/src/pages/ardnotes/`.
- Backend SPA/auth boundary: `backend/app/main.py`.

## Known limitations

- Finance Reports is a placeholder route.
- No offline/PWA support.
- Cross-entity search aggregation is in-memory and intended for a personal dataset.
- Browser/device verification is dated evidence recorded in `.agents/PATCH_NOTES.md`; automated commands should be rerun for each change.

See [WEB_ARCHITECTURE.md](WEB_ARCHITECTURE.md) for architecture and the root [README](../../README.md) for commands.
