# M15 — React + Vite + TypeScript Web Foundation

Created: 2026-06-29
Branch: feature/web-redesign-prep
Status: BUILD VERIFIED · AUTOMATED TESTED

---

## 1. Overview

M15 builds the React + Vite + TypeScript frontend foundation for Paralife Web. It coexists with the existing vanilla JS/Jinja2 Web without replacing or disrupting it.

Chosen base route: `/app`

- `/app` and `/app/*` serve the React SPA (requires auth cookie).
- All existing routes (`/`, `/login`, `/logout`, `/notes/*`, `/api/*`, `/static/*`) are untouched.
- The SPA client-side router handles sub-routes such as `/app/dashboard`, `/app/finance/transactions`.

---

## 2. Folder Structure

```
web/                          ← React + Vite + TypeScript project
├── index.html                ← SPA entry point
├── package.json
├── vite.config.ts            ← base: '/static/web-app/', builds to backend/app/static/web-app/
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── eslint.config.js
└── src/
    ├── main.tsx              ← React entry
    ├── App.tsx               ← Router + providers
    ├── global.css            ← Reset + global styles
    ├── tokens.css            ← Design tokens (CSS custom properties)
    ├── vite-env.d.ts         ← Vite/CSS module types
    ├── api/
    │   ├── client.ts         ← Typed fetch client (credentials, CSRF, 401)
    │   └── bootstrap.ts      ← /api/bootstrap typed call
    ├── session/
    │   └── SessionContext.tsx ← Bootstrap/session layer (loading/auth/unauthorized/error)
    ├── shell/
    │   ├── AppShell.tsx      ← Layout: Sidebar + Header + content outlet
    │   ├── AppShell.module.css
    │   ├── Sidebar.tsx       ← Persistent nav (expanded 240px / collapsed 64px)
    │   ├── Sidebar.module.css
    │   ├── Header.tsx        ← Sticky header (title, search placeholder, quick capture, profile)
    │   ├── Header.module.css
    │   ├── ShellTitleContext.tsx ← PageTitle component + useShellTitle hook
    │   └── ShellTitleContext.module.css
    ├── components/
    │   ├── Badge/            ← Badge (default/success/warning/danger/info/module colors)
    │   ├── Button/           ← Button (primary/secondary/ghost/danger, sm/md)
    │   ├── Drawer/           ← Drawer (right panel, Escape to close)
    │   ├── EmptyState/       ← Empty state with icon/title/description/action
    │   ├── ErrorState/       ← Error state with retry
    │   ├── Input/            ← Input with label/error/hint
    │   ├── Modal/            ← Modal (Escape to close, backdrop click)
    │   ├── Select/           ← Select with label/error
    │   ├── Skeleton/         ← Skeleton + SkeletonRow shimmer
    │   ├── Table/            ← Data table (sort, selection, bulk, empty state)
    │   ├── Tabs/             ← Horizontal tabs
    │   └── Toast/            ← Toast system (success/error/info, auto-dismiss 4s)
    ├── fixtures/
    │   └── finance.ts        ← Isolated fixture adapter for Finance Transactions PoC
    └── pages/
        ├── Dashboard.tsx     ← Dashboard page
        ├── Placeholder.tsx   ← Restrained placeholder for unimplemented modules
        └── finance/
            └── FinanceTransactions.tsx ← Finance Transactions PoC (fixture data)
```

---

## 3. Local Development

```bash
# Start backend (from project root)
cd source && uvicorn app.main:app --reload

# Start frontend dev server (from web/)
cd web && npm run dev
# Dev server proxies /api/* to http://127.0.0.1:8000
# Visit http://localhost:5173/app
```

---

## 4. Production Build

```bash
cd web && npm run build
# Output: backend/app/static/web-app/
# Assets served at /static/web-app/assets/*
# index.html served at /app and /app/* by FastAPI
```

Do not commit `web/node_modules/` or `backend/app/static/web-app/` (both in .gitignore).

---

## 5. FastAPI Integration

File: `backend/app/main.py`

- `GET /app` and `GET /app/{path:path}` → serve `backend/app/static/web-app/index.html`
- Requires valid session cookie; unauthenticated requests redirect to `/login`
- If `index.html` is not present (frontend not built), returns a clear 503 response
- `/api/*` routes are never swallowed — FastAPI explicit routes take priority
- `/notes/*` public routes are unaffected
- `/static/*` StaticFiles mount serves `backend/app/static/` including `web-app/assets/`

---

## 6. Design Tokens

File: `web/src/tokens.css` — all values are CSS custom properties, no scattered hardcoded values.

| Token group | Examples |
|---|---|
| Canvas & Surface | `--color-canvas`, `--color-surface`, `--color-surface-low` |
| Text | `--color-text-primary`, `--color-text-secondary`, `--color-text-placeholder` |
| Border | `--color-border`, `--color-border-strong` |
| Primary accent | `--color-primary` (#565b89 periwinkle), `--color-primary-container`, `--color-primary-subtle` |
| Module accents | `--color-workspace`, `--color-ardspace`, `--color-finance`, `--color-ardnotes` |
| Semantic | `--color-success*`, `--color-warning*`, `--color-danger*`, `--color-info*` |
| Typography | `--font-family`, `--font-size-*`, `--font-weight-*`, `--line-height-*` |
| Spacing | `--space-1` (4px) through `--space-10` (40px), 8px base rhythm |
| Radius | `--radius-sm` (4px) → `--radius-lg` (12px) → `--radius-full` |
| Shadows | `--shadow-overlay`, `--shadow-modal` |
| Layout | `--sidebar-width` (240px), `--sidebar-collapsed` (64px), `--header-height` (56px) |

---

## 7. Typed API Client

File: `web/src/api/client.ts`

- `credentials: 'include'` on all requests
- `X-CSRF-Token` header injected automatically on mutating methods (POST/PUT/PATCH/DELETE)
- CSRF token set via `setCsrfToken()` after bootstrap load
- `401` → throws `UnauthorizedError` (triggers redirect to `/login`)
- Standardized `ApiError` with status + message
- AbortSignal support on GET requests
- No token storage in localStorage

---

## 8. Bootstrap/Session Layer

File: `web/src/session/SessionContext.tsx`

States:
- `loading` — fetching `/api/bootstrap`
- `authenticated` — valid session, user available
- `unauthorized` — 401 → redirects to `/login`
- `error` — network or server error, retryable

CSRF token is set into the API client as soon as bootstrap resolves. The `AuthGate` component in `App.tsx` gates the app shell until authentication is confirmed.

---

## 9. Finance Transactions PoC

File: `web/src/pages/finance/FinanceTransactions.tsx`
Fixture: `web/src/fixtures/finance.ts`

The fixture adapter is the only data source — all `queryTransactions()` calls are local. The adapter is self-contained and isolated from UI components. Replacing it with the real Finance API adapter in M17 requires only changing the import in `FinanceTransactions.tsx`.

The screen includes:
- Finance module tabs (Transactions active; other tabs show a "not migrated" placeholder)
- Fixture notice banner
- Page header with action button
- Filter bar: search, account, direction, status, clear
- Bulk selection with action bar
- Dense management table with row selection
- Status badges, direction icons, IDR formatting (Intl.NumberFormat)
- Category chips using Finance module accent
- Pagination (10 per page)
- Empty state for no results / filtered no-results

---

## 10. Module Routes

| Route | Component | Status |
|---|---|---|
| `/app` | Dashboard | Implemented (static summary) |
| `/app/workspace` | Placeholder | Placeholder |
| `/app/ardspace` | Placeholder | Placeholder |
| `/app/finance` | FinanceTransactions | PoC (fixture data) |
| `/app/finance/transactions` | FinanceTransactions | PoC (fixture data) |
| `/app/ardnotes` | Placeholder | Placeholder |
| `/app/areas-routines` | Placeholder | Placeholder |
| `/app/worknowledge` | Placeholder | Placeholder |
| `/app/tools` | Placeholder | Placeholder |
| `/app/settings` | Placeholder | Placeholder |

---

## 11. Known Limitations

- Finance Transactions uses fixture data; real Finance backend is planned for M16/M17.
- All modules other than Dashboard and Finance show restrained placeholder pages.
- Legacy vanilla JS/Jinja2 Web remains active at `/` during incremental migration.
- No dark mode (light mode only per design brief).
- No responsive/mobile optimization (desktop-first per design brief).
- Stitch is visual reference only; implementation follows IA and design token docs.
- Browser verification not performed in this milestone (no live server access).
- Docker/container and deployment not verified.

---

## 12. Migration Strategy

The React frontend is incremental. The legacy Web remains at `/` and continues to work until each module is migrated. Per-module migration follows the same pattern:

1. Implement the real API adapter replacing the fixture import.
2. Replace the `<Placeholder>` route with the real page component.
3. Update this document and `CURRENT_STATE.md` when the module is verified.

Never delete the legacy Web routes until the React replacement is fully verified.
