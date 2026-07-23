# Web Architecture

Last verified: 2026-07-14 final repository inspection.

Paralife Web is a React 18/TypeScript single-page application under `web/`. Vite builds it into `backend/app/static/web-app/`; FastAPI serves `/login`, `/app`, and `/app/*` from that generated index. Jinja, backend templates, the vanilla `app-v1.2` bundle, public Notes rendering, and public media delivery have been removed.

## Request flow

```text
Browser -> reverse proxy/TLS -> FastAPI
  /login, /app/*          -> generated React index
  /static/*               -> tracked assets + generated Vite assets
  /api/*                  -> authenticated JSON APIs
  /notes, /notes/{slug}   -> 410 Gone
```

The tracked Compose file binds locally by default. Production routing is supplied by a separate operational override that joins `proxy-net`; APIs and frontend code are not coupled to that network.

## Authentication and client state

- `POST /api/login` creates a server-side session and returns the CSRF token.
- The HttpOnly session cookie is sent with `credentials: include`.
- `GET /api/bootstrap` hydrates authenticated identity and shared bootstrap data.
- Mutating API helpers attach `X-CSRF-Token`.
- `safeNextPath()` accepts only internal `/app` paths.
- Server deep links preserve path/query through the login redirect.
- `useApiData()` redirects expired read sessions to login; mutation errors remain visible to the active form.

## Routing and modules

`web/src/App.tsx` defines authenticated routes for Dashboard, Workspace, Ardspace, Matrix, Timebox, Reports, Ardfinance, Ardnotes, Areas/Routines/Playbooks, Search, Workknowledge, Tools, Settings, and Backup. Task and Activity list routes redirect to the unified items page while detail routes remain entity-specific.

API modules under `web/src/api/` use the shared typed `apiFetch` wrapper. CSS Modules contain component/page styling; `tokens.css` contains design tokens. Reusable modal, form, table, relation-combobox, feedback, and attachment components live under `web/src/components/`.

## Build and test

```bash
cd web
npm ci
npm run lint
npm run typecheck
npm run test -- --run
npm run build
```

Vite build output is generated and ignored. The backend health endpoint returns 503 in a clean checkout until the SPA is built; this prevents a container with missing UI assets from appearing healthy.

## Current limitations

- Finance Reports is an intentional placeholder.
- No offline/PWA support.
- Authorization follows the backend's single-owner/shared-data model.

Pre-React design and migration documents remain under `docs/web/` with explicit historical labels; this file and [CURRENT_STATE.md](CURRENT_STATE.md) are canonical.
