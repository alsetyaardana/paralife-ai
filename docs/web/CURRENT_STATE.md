# Web Client — Current State

Last updated: 2026-07-14 (React-only closure pass)
Branch: codex/repo-cleanup-security-audit
Status: **React/Vite is the only active Web UI implementation.** Login is React. Jinja rendering has been removed entirely.

> **2026-07-14 (React-only closure):** Login has been migrated from the Jinja `/login` form to a
> React route (`web/src/pages/auth/LoginPage.tsx`), backed by the existing `POST /api/login` JSON
> endpoint. Public Notes (`/notes`, `/notes/{slug}`) are no longer rendered by Paralife at all —
> both now return `410 Gone`; publishing a note now hands off to a configured n8n webhook, which
> is responsible for generating the public static site on GitHub Pages. `backend/app/templates/`,
> `Jinja2Templates`, `TemplateResponse`, and the `Jinja2` dependency have all been removed. The
> unauthenticated `GET /media/{attachment_id}` route was also removed (its only consumer was the
> now-deleted Public Notes pages). See `docs/security/WEB_SECURITY_AUDIT.md` §9 for full detail.
>
> The previous (2026-06-30) addendum below, which described the Jinja login/Public Notes pages as
> "intentionally outside the SPA, not remnants of it," is superseded by the above.

---

## 1. Framework & Language

The Web client is a standalone React SPA under `web/`, served by a Vite dev server in development and built into `backend/app/static/web-app/` for production.

| Item | Value |
|---|---|
| Language | TypeScript (strict, `noUnusedLocals: true`, `jsx: "react-jsx"`) |
| Framework | React 18 |
| Build tool | Vite 5 |
| Router | React Router v6 (nested routes) |
| Styling | CSS Modules + CSS custom properties |
| HTTP client | Browser `fetch()` via typed `apiFetch` wrapper (`web/src/api/client.ts`) |
| Backend | FastAPI (Python 3.14 local dev / 3.13.14 production), SQLAlchemy, SQLite |
| Icons | Lucide React |
| Testing | Vitest + @testing-library/react (jsdom) |
| Dev server | `npm run dev` on port 5173; `/api`, `/login`, `/logout` proxied to `localhost:8000` |

---

## 2. Auth Flow

- Login: React route `/login` (`web/src/pages/auth/LoginPage.tsx`), calls `POST /api/login` (JSON) via `web/src/api/auth.ts`. `POST /api/logout` for logout. Both JSON endpoints are also used by the Android client — preserved unchanged.
- Bootstrap: `GET /api/bootstrap` → returns `{ csrf_token, user, settings }` on auth success, 401 when not logged in
- Session: `SessionContext` (`web/src/session/SessionContext.tsx`) — status: `loading | authenticated | unauthorized | error`
- Unauthorized (client-side nav) → `AuthGate` in `App.tsx` redirects to `/login?next=<current path>` (`window.location.href`)
- Unauthorized (server-side, first load of a protected deep link) → FastAPI's `_serve_spa`/global 401 handler in `backend/app/main.py` redirect to `/login?next=<url-encoded original path+query>`
- `next` validation: `web/src/session/safeRedirect.ts` `safeNextPath()` only allows internal `/app/...` paths; rejects absolute URLs, `//host` protocol-relative, `javascript:`, `data:` — falls back to `/app`
- CSRF: token from bootstrap/login response, injected as `X-CSRF-Token` header on all mutating requests
- Cookies: httpOnly, `credentials: 'include'` on all fetches

---

## 3. Routing

Entry: `web/src/App.tsx`

```
/app                           → Dashboard (real command-day data)
/app/workspace                 → WorkspaceOverview
/app/workspace/projects        → ProjectList
/app/workspace/projects/:id    → ProjectDetail
/app/workspace/items           → WorkspaceItemsPage (M2: unified Task & Activity)
/app/workspace/tasks           → redirects to /app/workspace/items?item_type=task (legacy bookmark compat)
/app/workspace/tasks/:id       → TaskDetail (unchanged — create/edit stay entity-specific)
/app/workspace/activities      → redirects to /app/workspace/items?item_type=activity (legacy bookmark compat)
/app/workspace/activities/:id  → ActivityDetail (unchanged)
/app/workspace/matrix          → MatrixPage (Eisenhower)
/app/workspace/timebox         → TimeboxPage
/app/ardspace                  → WorkspaceOverview (module=ardspace)
/app/ardspace/projects         → ProjectList (module=ardspace)
/app/ardspace/projects/:id     → ProjectDetail (module=ardspace)
/app/ardspace/items            → WorkspaceItemsPage (module=ardspace)
/app/ardspace/tasks            → redirects to /app/ardspace/items?item_type=task
/app/ardspace/tasks/:id        → TaskDetail (module=ardspace)
/app/ardspace/activities       → redirects to /app/ardspace/items?item_type=activity
/app/ardspace/activities/:id   → ActivityDetail (module=ardspace)
/app/ardspace/matrix           → MatrixPage (module=ardspace)
/app/finance                   → FinanceOverview
/app/finance/accounts          → AccountList
/app/finance/accounts/:id      → AccountDetail
/app/finance/transactions      → TransactionList
/app/finance/transactions/:id  → TransactionDetail
/app/finance/reimbursements    → ReimbursementList
/app/finance/categories        → CategoryList
/app/finance/import            → ImportPage
/app/finance/import/history    → ImportHistoryList
/app/finance/import/history/:id → ImportBatchDetail
/app/finance/reports           → ReportsPlaceholder
/app/areas-routines            → AreasRoutinesOverview
/app/areas-routines/areas      → AreaList
/app/areas-routines/areas/:id  → AreaDetail
/app/areas-routines/routines   → RoutineList
/app/areas-routines/routines/:id → RoutineDetail
/app/areas-routines/playbooks  → PlaybookList
/app/areas-routines/playbooks/:id → PlaybookDetail
/app/search                    → SearchPage (all entity types)
/app/ardnotes                  → NoteList (Ardnotes, inside ArdnotesLayout)
/app/ardnotes/new              → NoteNew (create note form)
/app/ardnotes/:noteId          → NoteDetail (view, edit, preview, publish/unpublish)
/app/worknowledge              → WorkknowledgePage (list + upload)
/app/worknowledge/:assetId     → WorkAssetDetail (metadata edit, preview, download)
/app/tools                     → ToolsPage (CRUD shortcuts)
/app/settings                  → SettingsPage (AI settings, masked keys, logout)
/app/backup                    → BackupPage (JSON export, ZIP backup)
*                              → redirect to /app
```

---

## 4. API Layer

All API clients in `web/src/api/`:

| File | Coverage |
|---|---|
| `client.ts` | `apiFetch`, `apiGet/Post/Put/Patch/Delete`, `ApiError`, `UnauthorizedError` |
| `bootstrap.ts` | `fetchBootstrap` |
| `finance.ts` | `financeAccounts`, `financeTransactions`, `financeCategories`, `financeSummary`, `financeImport` |
| `workspace.ts` | `projectsApi`, `tasksApi`, `activitiesApi`, `categoriesApi` — full CRUD + list with filters |
| `ardspace.ts` | `areasApi`, `routinesApi` (incl. complete/uncomplete/logs), `playbooksApi` — full CRUD |
| `command.ts` | `commandDayApi` (`GET /api/command-day`), `timeboxApi` (`PATCH /api/timeboxes/:type/:id`) |
| `search.ts` | `searchApi.search(q, opts)` → 7 entity types with route field |
| `notes.ts` | `notesApi.list/get/create/update/delete/publish/unpublish/preview/listCategories/createCategory` |
| `worknowledge.ts` | `worknowledgeApi.list/get/create/update/delete` |
| `tools.ts` | `toolsApi.list/create/update/delete` |
| `settings.ts` | `settingsApi.getAI/updateAI/testAI` |
| `capture.ts` | `captureApi.capture/apply` |

Pagination response shape: `{ items, total, page, page_size, total_pages }`.

---

## 5. Finance Module (M16 + M17 — Complete)

### Backend (M16)
- 19 endpoints under `/api/ardfinance/`
- Accounts, Transactions, Categories, Summary, Reimbursements, Import (CSV/XLSX preview + commit)
- Transfer: `POST /api/ardfinance/transactions` with `transfer_to_account_id` creates two linked rows atomically
- `Transaction.linked_transaction: LinkedTransactionSummary | null` — contains paired row's account name

### Frontend (M17)
- Full Finance SPA: Overview, Accounts, Transactions, Reimbursements, Categories, Import, Import History
- `FinanceLayout` with sidebar navigation
- Real-time data from API (no fixture data)
- Transfer UI: 3-mode TransactionForm (Pengeluaran / Pemasukan / Transfer)

### M17 Correction Pass (2026-06-30)
Transfer presentation fixed:
- Transfer rows show **"Transfer Masuk" / "Transfer Keluar"** (neutral badge) instead of Pemasukan/Pengeluaran
- Account column shows **"BCA → SEABANK"** route via `linked_transaction.account_name`
- `TransactionDetail` shows "Akun Asal" / "Akun Tujuan" for transfer rows; linked transaction is navigable
- Logic centralized in `financeUtils.tsx`: `TransferBadge`, `TransferAccountRoute`, updated `DirectionBadge`

---

## 6. Component Library

Under `web/src/components/`:

| Component | Notes |
|---|---|
| `Badge` | colors: success / danger / warning / info / default |
| `Button` | variants: primary / secondary / danger / ghost |
| `Input` | labeled input |
| `Select` | labeled select |
| `Table` | generic keyed table with column config |
| `Drawer` | slide-in panel |
| `Toast` + `ToastProvider` | notification system |
| `EmptyState` | empty list placeholder |
| `ErrorState` | error + retry |
| `Skeleton` | loading placeholder rows |
| `QuickCapture` | modal overlay: AI Capture input → review → apply flow; opened from header `+` button |

---

## 7. Data Hooks

`web/src/hooks/useApiData.ts`:
- Returns `[state, reload]`
- State: `{ status: 'loading' } | { status: 'ok', data: T } | { status: 'error', message: string }`
- AbortController on dependency change; cleanup on unmount

---

## 8. Test Coverage

27 frontend tests passing (Vitest):

| File | Tests |
|---|---|
| `FinanceOverview.test.tsx` | 5 — summary labels, account name, transfer badge, account route, outstanding banner |
| `TransactionList.test.tsx` | 8 — description, count, empty state, drawer, transfer badges, account route, normal expense |
| `ReimbursementList.test.tsx` | 3 — render, outstanding, settle button |
| `finance.test.ts` | 11 — API client type checks |

---

## 9. Build

```powershell
# Dev
npm run dev -- --host   # port 5173, proxy /api to localhost:8000

# Production build
npm run build           # outputs to ../backend/app/static/web-app/
```

---

## 10. Known Limitations

> **Stale-doc correction (2026-07-13):** item 1 below ("Workspace is a placeholder stub") is out of date — Workspace/Ardspace (Projects, Tasks, Activities, Matrix, Timebox) has been actively built out since this file was last refreshed on 2026-06-30 and is in daily use. See `.agents/PATCH_NOTES.md` for the current Workspace changelog, starting with the 2026-07-13 "Pending & Deferred Lifecycle" entry. This file's Workspace section still needs a full content refresh (tracked as follow-up work) — treat the routes/component inventory above as historical unless verified against source.

1. ~~**Finance only** — other modules (Workspace, Ardspace, Ardnotes, etc.) are Placeholder stubs.~~ Superseded — see correction note above.
2. **No import XLSX preview** — ImportPage uses file upload with CSV/XLSX but preview is via JSON payload; `previewFile` sends FormData.
3. **No offline/PWA support.**
4. **FastAPI `asyncio.iscoroutinefunction` deprecation** — Python 3.14 emits DeprecationWarning from FastAPI 0.115.12 internals; no runtime impact; requires FastAPI upgrade before Python 3.16.
5. **Transfer row merging not implemented** — both sides of a transfer appear as separate rows. Deferred.
6. Milestones 1 (Pending/Deferred status lifecycle), 2 (unified Task & Activity page), 3 (actionable Overview), and 4 (Workspace Report + bulk archive) are BROWSER VERIFIED as of 2026-07-13; the Editing Speedrun (large edit modal, paginated relation dropdowns, compact filter toolbar) and Final Polish (Global Search historical scope, favicon, mobile toolbar fix) are BROWSER VERIFIED as of 2026-07-14 — see `.agents/PATCH_NOTES.md` for the full verification breakdown.
7. **Sidebar does not collapse at mobile viewport widths** — found while verifying the mobile filter toolbar (2026-07-14): `Sidebar.tsx`'s `.collapsed` CSS class is applied correctly on toggle and the `--sidebar-collapsed` (64px) variable resolves correctly, but the rendered width stays at the full 240px regardless — a pre-existing CSS specificity/ordering bug unrelated to this branch's changes. Fixing it is out of scope (non-goal: "jangan redesign sidebar"); it means the app's real narrow-viewport experience is more cramped than the isolated Task & Activity toolbar fix below implies, since the sidebar consumes most of a 375px viewport today.

### Unified Task & Activity (M2, 2026-07-13)

`GET /api/workspace/items` (`backend/app/features/workspace/router.py`) returns a paginated, server-side-filtered, server-side-sorted read projection combining Task and Activity via SQL `UNION ALL` — Task and Activity remain separate tables/models; only the read view is unified. Response shape: `{items, page, page_size, total, total_pages}` (same convention as Finance's `PaginatedTransactions`). Identity on the frontend is `item_type:id` (see `workspaceItemKey()`), never bare `id`, since Task/Activity ids can collide. Web page: `WorkspaceItemsPage` at `/workspace/items` (and `/ardspace/items`), replacing the separate Task/Activity sidebar tabs with one "Task & Activity" tab. Old `/workspace/tasks`/`/workspace/activities` list routes now redirect to the unified page with the matching `item_type` filter; detail/edit routes are untouched.

### Actionable Overview (M3, 2026-07-13)

`WorkspaceOverview`'s four stat cards (Proyek Aktif, Task Terbuka, Task Terlambat, Aktivitas Minggu Ini) are real links, each count sourced from the same query its destination list uses — no duplicated frontend filter logic:

- **Proyek Aktif** = `Project.status == 'active'` → `/workspace/projects?status=active` (now URL-persisted on `ProjectList`).
- **Task Terbuka** = `status IN (todo, pending, doing, deferred)`, via new `GET /api/workspace/items?status_group=open` → `/workspace/items?item_type=task&status_group=open`.
- **Task Terlambat** = `item_type=task`, `status IN (todo, pending, doing)`, `scheduled_date < business_today()`, via new `overdue=true` → `/workspace/items?item_type=task&overdue=true`. Deferred/done/archived never count as overdue.
- **Aktivitas Minggu Ini** = `Activity.timebox_date` within the current Monday–Sunday week (`weekStartISO()`/`weekEndISO()`) → `/workspace/items?item_type=activity&date_from=<mon>&date_to=<sun>`.

`status_group` and `overdue` are mutually exclusive with each other's ambiguous combinations (`status`+`status_group` together, or `overdue` with a non-`task` `item_type`) — both return `422`, and the frontend parser normalizes those combinations away before ever sending them. Workspace and Ardspace contexts never cross — every href is built from `moduleBasePath(module)`. "Proyek Aktif" preview is capped at 5 with a "Lihat Semua Proyek Aktif" link. Metric fetches use `page_size=1` (reading only `total`). As of M4, Overview issues **zero** Task/Activity list requests at all — the legacy "Laporan Workspace" full-list preview was removed (see M4 below); a "Buka Workspace Report" link replaces it.

### Workspace Report and Bulk Archive (M4, 2026-07-13)

`GET /api/workspace/report` — same `UNION ALL`/pagination pattern as the M2 unified endpoint, fixed to `status='done' AND completed_at IS NOT NULL` (archived always excluded), filtered/sorted by `completed_at` (never scheduled/created/updated date). Params: `item_type`, `module`, `project_id`, `search`, `date_from/to`, `sort`, `order`, pagination. `POST /api/workspace/report/archive` bulk-archives `{item_type, id}` pairs — each validated independently (exists, currently `done`) and archived via the existing `apply_lifecycle_transition()`, preserving `completed_at`/notes/outcome/project exactly; response reports per-item success/failure (`archived_count`/`failed_count`/`failed: [{item_type, id, reason}]`) rather than an all-or-nothing result.

Web page `ReportPage` at `/workspace/report` (and `/ardspace/report`) — sidebar now has a **Report** tab (`Overview / Proyek / Task & Activity / Matrix / Timebox / Report`). Period presets: Minggu Ini (default), Minggu Lalu, Bulan Ini, Custom (Senin–Minggu boundaries, same helper as M3's Overview metric). Table shows Type, Title (opens the real detail page), completed date, Project (link, or "Tanpa Proyek" — always for Activity), Module, Outcome/Notes preview, Status. Checkbox selection is current-page-only; bulk archive requires a confirmation naming exact Task/Activity counts.

The Task & Activity page's Status dropdown now includes **"Terbuka"** (→ `status_group=open`), so arriving from the Overview "Task Terbuka" metric shows the dropdown correctly reflecting the active filter instead of "Semua status".

### Task/Activity Status Semantics (as of 2026-07-13)

Six statuses, each with a distinct UI label and non-overlapping meaning (helper text renders under the status select in both create/edit forms):

| Internal | Label UI | Meaning |
|---|---|---|
| `todo` | Siap Dikerjakan | Actionable, not yet started |
| `pending` | Menunggu | Blocked on someone/something external |
| `doing` | Dikerjakan | Actively being worked |
| `deferred` | Tertunda | Intentionally postponed; shows original/rescheduled date context |
| `done` | Selesai | Finished, awaiting review/reporting — `completed_at` stamped |
| `archived` | Diarsipkan | Historical-record lifecycle state, not a work status — hidden from active lists by default, still searchable/filterable, never hard-deleted |

Archiving preserves `completed_at` and any deferred-date fields exactly as they were beforehand (see Archive Lifecycle Contract in `.agents/PATCH_NOTES.md`).

### Workspace Editing Speedrun — Large Modal, Paginated Relations, Compact Toolbar (2026-07-14)

**Large edit modal.** `EditModal` (`web/src/components/EditModal/EditModal.tsx`) replaces the narrow `Drawer` for Task and Activity create/edit: 94vw × 90vh on desktop (full-viewport on mobile), sticky header, focus trap (Tab/Shift+Tab cycling, initial focus into the body, focus return to the trigger on close), Escape/backdrop/X all route through the same unsaved-changes gate. `TaskForm`/`ActivityForm` gained opt-in props (`twoColumn`, `saveAndClose`, `onSavedStayOpen`, `onDirtyChange`) — existing Drawer-based callers (`WorkspaceOverview`, `Dashboard`) are untouched since they never pass them. `twoColumn` renders "Struktur & Jadwal" (left) / "Konteks & Hasil" (right) as a CSS grid that collapses to one column under 860px; `saveAndClose` swaps the single submit button for **Simpan** (stays open, tracks the created id internally so a second click updates rather than duplicate-creates) and **Simpan & Tutup** (closes only after a successful response). `WorkspaceItemsPage` row clicks now open the modal in place (fetching the full Task/Activity by id) instead of navigating to the detail route — URL page/filter state is therefore preserved automatically, since there's no navigation to lose it. A "Buka halaman detail →" link inside the modal keeps the legacy detail route (Delete, attachments) reachable. `TaskDetail`/`ActivityDetail`'s own Edit action uses the same `EditModal` now, so there is one editor implementation, not two.

**Paginated relation dropdowns.** New `GET /api/projects/options` and `GET /api/categories/options` (`backend/app/features/workspace/router.py`) — `module`, `search`, `page`, `page_size` (max 50, default 20), deterministic `name ASC, id ASC` ordering, `include_archived` for projects (categories have no archived state). Existing `/api/projects` and `/api/categories` are unchanged. `Activity` responses (list + detail) now also carry `category_name` (mirroring the existing `Task.project_name`), so the frontend never needs a dedicated detail fetch just to render a selected relation's label. `RelationCombobox` (`web/src/components/RelationCombobox/RelationCombobox.tsx`) is the frontend primitive: lazy fetch on open, 300ms debounced server-side search (query resets to page 1), bounded-height scrollable panel, "Muat Lebih Banyak" pagination, loading/empty/error+retry states, Arrow/Enter/Escape keyboard nav, stale-response guarding via a request-id ref. Wired into `TaskForm`'s Project field and `ActivityForm`'s Category field, replacing the previous full-list `<Select>`.

**Compact filter toolbar.** `WorkspaceItemsPage`'s primary filters (Search, Type, Status, Project, Date) are unchanged; a new "More Filters" popover (`web/src/components/Popover/Popover.tsx`) holds the Overdue toggle, which previously had no toolbar control at all (only a read-only note when deep-linked). The button shows an active count, e.g. "More Filters (1)"; the toggle is disabled unless Type=Task. Report's toolbar was left as-is (no secondary filters exist there today — nothing to move into an overflow panel; forcing one would be scope creep the spec explicitly warns against).

**Verification:** Backend 290/290 (274 baseline + 16 new — `backend/tests/test_workspace_relation_options.py`). Frontend 118/118 (90 baseline + 28 new across `EditModal.test.tsx`, `RelationCombobox.test.tsx`, `ActivityForm.test.tsx` rewrite, `WorkspaceItemsPage.test.tsx` additions). Lint/Typecheck/Build all PASS.

BROWSER VERIFIED (local dev, `uvicorn` + `vite`, not production): Task edit and Activity edit modals (size, two-column layout, Save stays open with a single `PUT`/no fetch-all on open, Save & Close closes with list refresh and filters/page preserved), Task and Activity create (single `POST`), unsaved-changes confirmation on Escape/backdrop/X/Cancel (all four paths — see fix below), mobile viewport (375×812 full-screen, single column, no horizontal overflow), and the Category `RelationCombobox` live network behavior: opening it fires exactly one `GET /api/categories/options?module=workspace&page=1&page_size=20`, typing a debounced search fires exactly one follow-up `GET .../options?...&search=tech&page=1&page_size=20` filtered server-side, and selecting an option closes/hydrates correctly with no further requests.

A real bug surfaced during this verification: the Cancel/Batal button called `onCancel` directly, bypassing the modal's dirty-check entirely (only Escape/backdrop/X asked for confirmation). Fixed by having `EditModal` forward a `requestClose()` handle via ref that all four call sites' Cancel buttons now use — re-verified live afterward.

### Final Polish — Global Search Historical Scope, Favicon, Verification Gaps (2026-07-14)

**Global Search default scope.** `GET /api/search` (`backend/app/features/search/router.py`) now defaults to `include_completed=true` and `include_archived=true` (previously `include_archived` defaulted to `false` and there was no completed/done concept at all), so Search covers the full historical record by default: `todo/pending/doing/deferred/done/archived` for Task and Activity, plus `active/done/archived` for Project. The two flags are independent — `include_completed=false` excludes only `status=done`; `include_archived=false` excludes only `status=archived`; neither touches the other. Area/Routine/Playbook/Note have no "done" concept, so `include_completed` doesn't apply to them (only `include_archived` does, unchanged from before). Search now also matches `Task.notes` and `Activity.notes`/`outcome`, not just title, with a matched-snippet fallback in the response's `content` field. Results are paginated (`page`/`page_size`, replacing the old flat `limit` param) and deterministically sorted (`updated_at desc`, entity_type/id tiebreak) — no more flat unpaginated dump. `Task`/`Activity` results now carry `completed_at` for the search page's completed-date display.

**Global Search UX.** `SearchPage` (`web/src/pages/search/SearchPage.tsx`) persists `q`/`item_type`/`include_completed`/`include_archived`/`page` in the URL via a new `searchQuery.ts` parser (same pattern as `workspaceItemsQuery.ts`), so refresh and browser back/forward restore state exactly — confirmed live. Typing now debounces (300ms) instead of requiring a submit click. "Sertakan selesai" and "Sertakan diarsipkan" are two independent, visibly-bordered toggle controls (not a single combined checkbox, not just a color change) — both checked by default. A filter-summary line states the active scope in plain language (e.g. "Pencarian mencakup seluruh item, termasuk selesai dan arsip."). Results show a dedicated "Diarsipkan" badge (suppressing the redundant plain status badge when status is already archived), the matched snippet, and a completed date for done/archived items. Empty state offers a one-click "Reset Filter" back to the full default scope; error state keeps the typed query intact.

**Favicon.** Replaced with a bold white "P" on a pastel periwinkle rounded square (`--color-primary-container` token) — `favicon.svg` (primary), regenerated `favicon.ico`/`favicon-32x32.png`/`favicon-16x16.png` fallbacks. Confirmed legible undetailed at 16×16.

**Verification:** Backend 309/309 (290 baseline + 19 new in `test_search.py`). Frontend 155/155 (118 baseline + 37 new: `SearchPage.test.tsx`, `searchQuery.test.ts`, `favicon.test.ts`, `TaskForm.test.tsx` save-error coverage). Lint/Typecheck/Build all PASS.

BROWSER VERIFIED (local dev, not production): Global Search — both toggles checked by default showing all 6 statuses × Task/Activity; unchecking "Sertakan selesai" hides Done but keeps Archived; unchecking "Sertakan diarsipkan" hides Archived but keeps Done; unchecking both shows only active statuses; notes search and outcome search both match with correct snippets; hard refresh and browser-back both restore the exact query/toggle state; clicking a Task result and an Activity result each open the correct detail page. Favicon: `favicon.svg` returns 200 (no 404), referenced first in `index.html`. Project `RelationCombobox`: opening fires one `GET /api/projects/options?...page=1&page_size=20` request, "Muat Lebih Banyak" fires one next-page request with no duplicate options (26 unique after 2 pages, using 26 temporary dev-only projects seeded and removed within this session since production data alone wasn't enough to trigger Load More), server-side search fires one debounced request and correctly filters to a single match, and selecting an option adds zero further requests.

**Mobile toolbar fix.** Live measurement at 375×812 surfaced a genuine, unrelated pre-existing bug: the app's sidebar doesn't actually collapse at narrow widths (see Known Limitations #7) and eats most of the viewport, which confounds any mobile toolbar assessment done in the browser as-is. Measuring the toolbar in isolation (sidebar hidden for measurement purposes only, no code change) showed it wrapped into ~5 rows even with adequate width; an isolated CSS-only fix (search input takes its own full-width row, date inputs capped at 42% width so both fit one row) brought that down to ~4 rows with no horizontal overflow — see `.agents/PATCH_NOTES.md` for the exact before/after measurements. This is a genuine improvement but not a full mobile redesign (explicitly out of scope), and the pre-existing sidebar bug means the *actual* current mobile experience is still cramped until that separate issue is fixed.

**Save-error verification.** No `TaskForm.test.tsx` existed before this branch. Added coverage for a failed Save keeping the modal open with input intact and the error shown, a successful retry with no duplicate create, and a repeated Simpan after success updating rather than re-creating — automated only; not additionally forced via a live network failure in the browser (deemed unnecessary given the equivalent live-verified behavior in the Editing Speedrun pass and this new automated coverage).

NOT DEPLOYED. Production remains on `4fa6144`. Main development commit includes both the Editing Speedrun and this Final Polish work.

---

## 11. Repository Cleanup & Security Audit Closure (2026-07-14)

Branch `codex/repo-cleanup-security-audit` completed isolated Docker validation
without deploying production.

- Login is React-rendered at `/login`; JSON auth remains `/api/login`.
- Public Notes routes `/notes` and `/notes/{slug}` return 410 Gone.
- Legacy Jinja templates/static assets are removed; `Jinja2` is absent from the
  audit image.
- n8n publishing remains database-configured through `AISettings`, per owner
  decision, but client responses no longer expose raw upstream webhook bodies.
- Docker build uses `pydantic==2.13.4` and pip `--retries 10 --timeout 120` to
  keep the Python dependency install reproducible on the slow Docker host.
- Isolated audit container `paralife-audit-14abce0-app` on
  `127.0.0.1:18380` reached healthy state from source
  `61d62e6dabb2f7a1f9aa27b413cf7e7e53811d27`.
- Mock n8n validation covered success, HTTP 400, HTTP 500, timeout, connection
  failure, auth, CSRF, payload safety, publish-state behavior, and raw-response
  non-exposure.
- Production was not deployed/restarted/rebuilt and remains on commit `4fa6144`.
