# Patch Notes — Paralife AI

> File ini adalah catatan perubahan hidup (living changelog) yang WAJIB diperbarui oleh agen AI setiap kali menyelesaikan task apapun yang mengubah kode, konfigurasi, atau struktur proyek.

---

## [2026-07-13] - Phase A2: Workspace Report and Bulk Archive

### Report Semantics
Reporting inbox = `status == 'done' AND completed_at IS NOT NULL`, archived always excluded. Lifecycle contract: `done` = finished, awaiting weekly review; `archived` = reviewed, stored as historical record. Task and Activity remain separate tables — Report is a read projection plus one bulk-write action, not a new entity.

### Backend
- `GET /api/workspace/report` (`backend/app/features/workspace/router.py`) — same SQL `UNION ALL` + subquery-pagination pattern as the M2 `/api/workspace/items` endpoint, but with a **fixed** `status='done'` filter and `completed_at` (never `scheduled_date`/`created_at`/`updated_at`) as the date basis for both filtering and default sort (`sort=completed_at&order=desc`). Params: `page`, `page_size`, `item_type`, `module`, `project_id`, `search`, `date_from/to`, `sort`, `order`.
- `POST /api/workspace/report/archive` — bulk archive. Payload `{"items": [{"item_type": "task"|"activity", "id": N}, ...]}` (identity is always `item_type+id`, never bare `id`, since Task/Activity ids collide). Each entry validated independently (exists, currently `done`, valid `item_type`) and archived via the same `apply_lifecycle_transition()` used everywhere else in the app, so `completed_at`/notes/outcome/project/attachments are preserved exactly per the M1 archive contract — archiving never overwrites `completed_at` with an "archived at" timestamp. One DB commit for the whole batch, but failures are reported per-item (`{archived: [...], failed: [{item_type, id, reason}], archived_count, failed_count}`) rather than aborting everything if one entry is invalid.

### Frontend
- New `/workspace/report` (and `/ardspace/report`) page. Period presets: Minggu Ini (default), Minggu Lalu, Bulan Ini, Custom — Senin–Minggu boundaries via the same `weekStartISO()`/`weekEndISO()` helper M3's Overview metric uses (plus new `lastWeekStartISO()`/`lastWeekEndISO()` in `dateUtils.ts`). Table: Type badge, Title (opens the real Task/Activity detail page), Selesai (completed date), Project (clickable link, or "Tanpa Proyek" — always for Activity, which has no project relation), Module, Outcome preview, Notes preview, Status. Checkbox selection is current-page-only (Table's built-in `selectedKeys`/`onSelectRow`/`onSelectAll`); bulk-archive confirmation names exact counts ("Arsipkan 1 Task dan 1 Activity yang sudah direview?"); success/partial-failure toasts never claim full success when `failed_count > 0`.
- Sidebar gains a **Report** tab: `Overview / Proyek / Task & Activity / Matrix / Timebox / Report`. Task and Activity remain one combined tab (not re-split).
- Status dropdown on Task & Activity (`WorkspaceItemsPage`) now has a **"Terbuka"** option mapped to `status_group=open`, alongside the six exact statuses. Arriving via an Overview "Task Terbuka" link now shows "Terbuka" selected (previously showed "Semua status" despite the filter being correctly applied). Picking "Terbuka" clears exact `status`; picking an exact status clears `status_group` — never sent together (the backend 422s that combination).
- **Legacy "Laporan Workspace" removed from Overview** — it used to fetch every Task and Activity for the module just to render a Selesai/Tertunda preview. Overview now issues zero Task/Activity list requests; only the `page_size=1` unified-endpoint/report count queries for its four metric cards, plus the existing `status=active` project fetch. A "Buka Workspace Report" quick-action link replaces it.

### Testing
- Backend: 35 new tests (`tests/test_workspace_report.py`) — done inclusion/archived+active-status exclusion for both entities, completed_at-vs-scheduled/updated-date period correctness, this/last week and this-month/custom range boundaries, workspace/ardspace isolation, project reference (incl. Activity's "no project" case), pagination/sorting/count/search, and the full bulk-archive path (task/activity/mixed, completed_at/notes/outcome/project preservation, invalid-item and non-done rejection with per-item reasons, CSRF/auth requirements, partial-failure response shape). 274/274 backend tests passing (up from 239).
- Frontend: 20 new tests — `ReportPage.test.tsx` (18: mixed rendering, completed date, project link/"Tanpa Proyek", outcome/notes, period default+switching+custom inputs+URL persistence, pagination, individual/select-all/deselect-all, bulk-archive confirmation wording, success refetch, partial failure, loading/error-retry/empty states) and 2 new `WorkspaceItemsPage.test.tsx` cases for the "Terbuka" status-group UI. 90/90 frontend tests passing (up from 69). Typecheck (`tsc -b`, the authoritative build check — caught two `possibly undefined` errors `vitest run` alone missed), lint, and production build all clean.

### Browser Verification (BROWSER VERIFIED)
Full reporting workflow exercised against the local dev server: created a Task and an Activity with `status=done` (via the Task & Activity create forms) with notes/outcome filled in; both appeared in Report under "Minggu Ini" with correct completed date, Project ("Proyek Uji Coba" for the task, "Tanpa Proyek" for the activity), notes/outcome preview, and "Selesai" status. Selected both via "Pilih semua", clicked Arsipkan, confirmed the dialog read "Arsipkan 1 Task dan 1 Activity yang sudah direview?", archived via a single `POST /api/workspace/report/archive` request — both disappeared from Report immediately (0 item) and both showed up under the Task & Activity page's `status=archived` filter with `completed_at` unchanged ("13 Jul 2026", identical before/after). Overview's network requests confirmed zero `/api/tasks` or `/api/activities` list calls (only 3 `page_size=1` count queries + 1 active-project fetch) — the legacy fetch-all is gone. The "Terbuka" status option was confirmed present and correctly selected when landing from the Overview "Task Terbuka" link. Ardspace's `/ardspace/report` loads with its own project list and independent (empty) result set — no cross-context leakage. Console and network were clean throughout.
Test data (one Task, one Activity, both later archived) was created against a WAL-checkpointed backup of the local dev database and fully restored afterward, including removal of the temporary `smoketest` dev account.

### Known Limitations
- Partial-failure scenario (some items archive, others rejected) was exercised via automated test, not clicked through manually in the browser (both browser-created items were valid `done` items, so both archived successfully) — the toast wording and per-item reason reporting are automated-tested, not browser-verified for the failure path specifically.
- Relational dropdown pagination, fullscreen edit modal, and compact filter toolbar (next speedrun phase) are not implemented.
- Android was not touched or verified.

### Deployment
Not deployed. Merged to `main` and pushed to `origin/main` after all verification gates passed; no build/deploy to any server was performed.

---

## [2026-07-13] - Workspace M3: Actionable Overview

### Metric Semantics
Four Overview stat cards, each now a real link, each backed by the exact same server-side predicate its destination list uses (no separate frontend filter logic to drift out of sync):

| Metric | Definition | Destination |
|---|---|---|
| Proyek Aktif | `Project.status == 'active'` (existing model field, not derived from Task presence) | `/workspace/projects?status=active` |
| Task Terbuka | `Task.status IN (todo, pending, doing, deferred)` — new `status_group=open` | `/workspace/items?item_type=task&status_group=open` |
| Task Terlambat | `Task.status IN (todo, pending, doing)` AND `scheduled_date < business_today()` — new `overdue=true` | `/workspace/items?item_type=task&overdue=true` |
| Aktivitas Minggu Ini | `Activity.timebox_date` within the current Monday–Sunday week (`weekStartISO()`/`weekEndISO()`, the same helper the Task/Activity date-scope filters already use) | `/workspace/items?item_type=activity&date_from=<mon>&date_to=<sun>` |

Deferred is intentionally excluded from "overdue" (it was deliberately taken off the active plan) and included in "open" (it's still nominally active work, just not scheduled right now) — these are two different questions about the same status, not a contradiction.

### Backend — Unified Endpoint Extension
`GET /api/workspace/items` (introduced in M2) gains two additive, backward-compatible query params:
- `status_group=open` → `status IN (todo, pending, doing, deferred)`. Mutually exclusive with exact `status` — sending both is a `422` (an ambiguous URL is worse than an explicit rejection).
- `overdue=true` → forces `item_type=task`, `status IN (todo, pending, doing)`, `scheduled_date < business_today()` (excludes items without a scheduled date, and excludes today itself — only strictly-past dates count). Sending `overdue=true` with any `item_type` other than exactly `task` is a `422`.
- Uses `core.dates.business_today()` (app-timezone aware, currently `Asia/Jakarta`) for the overdue boundary — not naive UTC or browser-local date math.
- Existing `status`, `item_type`, `module`, `project_id`, `search`, `date_from/to`, pagination, and sorting are untouched; M2's 22 tests still pass unmodified.

### Frontend
- `WorkspaceOverview.tsx`: all four stat cards are now `<Link>` elements (real anchors — native keyboard focus, Enter-to-activate, `:focus-visible` outline, `cursor: pointer`, accessible label like "Lihat 7 task terbuka" via `aria-label`). Each metric's count comes from `workspaceItemsApi.list({..., page_size: 1})` reading `.total` — the same call, same predicate, the destination page itself will make (just with a bigger page). "Proyek Aktif" reuses the already-fetched `status=active` project list (previously fetched *unfiltered* just to filter client-side) for both the count and the capped-at-5 preview, with a "Lihat Semua Proyek Aktif" button.
- `workspaceItemsQuery.ts` / `api/workspace.ts`: typed parsing/serialization for `status_group` and `overdue`, with safe normalization of backend-invalid combinations (ambiguous status+status_group, overdue on non-task item_type) so a hand-edited URL degrades gracefully to a sane view instead of surfacing the backend's 422.
- `ProjectList.tsx`: `status` filter is now URL-persisted (`?status=active`, defaulting to `active` when the param is absent — matching prior local-state default), so refresh/back/bookmark all preserve it. Search and category filters are unchanged (still local-only) — out of scope for this milestone.
- Loading: cards show `—` (no layout shift). Error: the failing card alone shows `!` with a retry-hint title, the rest of Overview (and the other three cards) still render normally. Empty (count 0): card stays a fully clickable link to the (correctly empty) destination — never disabled.

### Explicitly Out of Scope (per this milestone's non-goals)
- The pre-existing "Laporan Workspace" (Selesai/Tertunda) section on Overview is **untouched** — it still fetches the full Task/Activity list for the module to build its completed/deferred previews. That's Workspace Report territory (an explicit non-goal this milestone); touching its data-fetching risked scope creep into Report work. The four *new* metric cards specifically avoid any fetch-all pattern (they use the `page_size=1` unified-endpoint count instead).
- Workspace Report, bulk archive, and Search default-scope changes are not part of this milestone.
- Android was not touched or verified.

### Testing
- Backend: 23 new tests (`tests/test_workspace_overview.py`) covering status_group inclusion/exclusion per status, overdue inclusion/exclusion per status (incl. today/future/no-date boundary cases using `business_today()`), the ambiguous-combination and wrong-item-type validation errors, invalid status_group normalization, and workspace/ardspace module isolation. 239/239 backend tests passing (up from 216).
- Frontend: 12 new tests (`WorkspaceOverview.test.tsx`) covering each metric's href/query-params, workspace-vs-ardspace routing, zero-count still-clickable, loading placeholder, per-card error state without blanking the page, real active-project count, and the 5-item preview cap with "Lihat Semua" link. 69/69 frontend tests passing (up from 58). Typecheck, lint, and production build all clean.

### Browser Verification (BROWSER VERIFIED)
All four metrics clicked end-to-end against the local dev server, in both Workspace and Ardspace context:
- Proyek Aktif (1) → Project list, `status=active` selected, 1 row, refresh preserves the filter.
- Task Terbuka (7) → unified list, `item_type=task&status_group=open`, exactly 7 rows, "Filter aktif: Task Terbuka" hint shown.
- Task Terlambat (7) → unified list, `item_type=task&overdue=true`, exactly 7 rows, none of them Done/Deferred/Archived.
- Aktivitas Minggu Ini (0 → 1 after creating a same-week Activity) → unified list, `item_type=activity&date_from=2026-07-13&date_to=2026-07-19` (correct Monday–Sunday week for that date), count updated live after the new Activity was saved.
- Ardspace Overview's links all pointed at `/app/ardspace/*` (never `/workspace/*`), with independent counts from Workspace (no cross-context leakage) — verified by clicking through to `/ardspace/items?...overdue=true` and seeing only the Ardspace task.
- Browser back from a destination list returned to Overview with its own state intact. Console and network were clean (no errors; initial Overview load issued exactly 6 requests — the pre-existing full task/activity/active-project fetches for Laporan Workspace, plus 3 lightweight `page_size=1` unified-endpoint count queries; no N+1, no full-dataset fetch introduced by the new metric cards).
- Test data (one Activity) was created against a WAL-checkpointed backup of the local dev database and fully restored afterward, including removal of the temporary `smoketest` dev account.

### Known Limitations
- The unified page's manual Status dropdown only offers exact statuses (todo/pending/.../archived), not "Terbuka" as a selectable option — arriving via the Overview metric shows the correct filtered results plus a small "Filter aktif: ..." text hint, but the dropdown control itself shows "Semua status". Adding a `status_group` option to that dropdown was out of scope (would touch the M2 filter UI, not this milestone's target).
- Workspace Report is not implemented — the pre-existing "Laporan Workspace" preview section is unchanged.
- Android was not touched or verified.

### Deployment
Not deployed. Merged to `main` and pushed to `origin/main` after all verification gates passed; no build/deploy to any server was performed.

---

## [2026-07-13] - Workspace M2: Unified Task & Activity Page

### Architecture
Task and Activity remain fully separate tables/models/write-endpoints — this milestone adds a **read-only normalized projection** for a combined browsing experience. Identity on the unified list is `item_type + id` (`workspaceItemKey()` in `web/src/api/workspace.ts`), never raw `id` alone, since Task and Activity ids can collide.

### Backend
- New `GET /api/workspace/items` (`backend/app/features/workspace/router.py`) — builds two per-entity `select()` projections (Task joined to Project for `project_name`/`module`; Activity has its own `module` column, no project) normalized to a shared column set (`item_type, title, status, module, project_id, project_name, scheduled_date, completed_at, original_scheduled_date, deferred_at, rescheduled_date, notes_preview, outcome_preview, created_at, updated_at`), combines them with SQL `UNION ALL`, then does count + `ORDER BY ... LIMIT ... OFFSET` **at the database level** — no fetch-all-then-merge-in-Python.
- Query params: `page` (≥1), `page_size` (1–100), `search` (title/notes/project-name or title/notes/outcome via `ILIKE`), `item_type` (`all|task|activity`, invalid → `all`), `status` (6 valid values; omitted or invalid → excludes `archived`; explicit `status=archived` shows only archived), `module`, `project_id` (activities never match — they have no project relation, so this correctly returns Task-only results, not an error), `date_from`/`date_to` (on `scheduled_date`), `sort` (`scheduled_date|updated_at|title`) + `order` (`asc|desc`).
- Deterministic ordering: primary column (nulls-last) → primary order → `item_type` → `id`, so pagination never duplicates or skips rows across pages regardless of tie density.
- Response shape matches the existing `PaginatedTransactions` convention: `{items, page, page_size, total, total_pages}`.
- Existing `/api/tasks`, `/api/activities` (GET/POST/PUT/DELETE) are completely untouched — this is additive only.

### Frontend
- New route `/workspace/items` (and `/ardspace/items`) → `WorkspaceItemsPage` (`web/src/pages/workspace/items/`). Renders mixed Task+Activity rows (Type badge, Title, Status, Module, Project, Jadwal, Selesai), a single **Tambah** dropdown (Tambah Task / Tambah Activity) opening the existing unmodified `TaskForm`/`ActivityForm` in a Drawer, server-side filters (search/type/status/project/date range), Previous/Next pagination (page size 25), and URL-persisted state via a typed `parseWorkspaceItemsQuery`/`serializeWorkspaceItemsQuery` (`workspaceItemsQuery.ts`) that falls back to safe defaults on invalid/garbage query strings instead of blanking the page.
- `WorkspaceLayout.tsx`/`ArdspaceLayout.tsx` sidebar tabs: the separate "Task"/"Aktivitas" tabs are replaced by one **"Task & Activity"** tab. Matrix and Timebox tabs are untouched (out of scope — the target-nav sketch in the milestone spec only called out the Task/Activity/Report change, not a full nav rebuild). No "Report" tab yet (that's a separate future milestone).
- Legacy routes `/workspace/tasks` and `/workspace/activities` now `<Navigate replace>` to `/workspace/items?item_type=task` / `?item_type=activity` — old bookmarks/deep links keep working. Detail/edit routes (`tasks/:id`, `activities/:id`) are untouched.
- **Design decision, flagged for review**: the milestone spec's "Module Filter (Semua/Work/Personal)" section describes an in-page picker, but the existing app architecture already scopes module via the Workspace-vs-Ardspace top-nav split (identical to how the old `TaskList`/`ActivityList` worked) — module `workspace`/`ardspace` maps 1:1 to Work/Personal. Adding a redundant in-page picker would introduce a new interaction paradigm not otherwise present in the app, so this was intentionally *not* added; the backend already accepts an arbitrary `module` param if a future milestone wants a true cross-module view.
- The old `TaskList.tsx`/`ActivityList.tsx` page components are unrouted (unreachable from the app) but were **not deleted** — no evidence they're needed elsewhere, kept as a reversible safety margin.

### Testing
- Backend: 22 new tests in `tests/test_workspace_items.py` (mixed task+activity return, id-collision safety, archived default exclusion/inclusion, item_type filtering, all 5 active statuses, module filtering, project filtering incl. activity's structural non-match, search across title/outcome/project-name, date range, pagination boundaries incl. no-overlap across pages, total/total_pages correctness, stable sort reconstruction across pages, invalid page/page_size/item_type/status handling, session auth requirement). 216/216 backend tests passing (up from 194).
- Frontend: 18 new tests (`WorkspaceItemsPage.test.tsx`: mixed rendering, deferred info, per-entity detail navigation, filter→request-param mapping, page-reset-on-filter-change, pagination, URL query parsing incl. invalid-input fallback, create dropdown, loading/error/empty/filtered-empty states, completed-date rendering; `WorkspaceLayout.test.tsx`: confirms one "Task & Activity" tab, no separate Task/Aktivitas/Report tabs). 58/58 frontend tests passing (up from 40). Typecheck, lint, and production build all clean.

### Browser Verification (BROWSER VERIFIED)
Exercised end-to-end against the local dev server: Workspace nav shows Overview/Proyek/Task & Activity/Matrix/Timebox (no separate Task/Activity/Report); `/workspace/tasks` and `/workspace/activities` redirect correctly to the filtered unified page; mixed Task+Activity rows render with correct type badges, project references, and status; clicking a Task row opens `TaskDetail`, clicking an Activity row opens `ActivityDetail`; browser back preserves the active filter; a garbage query string (`item_type=bogus&status=whatever&page=-99`) falls back to the unfiltered default instead of erroring or blanking; the Tambah dropdown creates both a Task and an Activity successfully and both appear in the list; archiving a task via its edit form makes it disappear from the default list and reappear under the Diarsipkan filter with its history intact. Console and network were clean throughout (no errors; only a single `/api/workspace/items` request per load plus one `/api/projects` call for the filter dropdown — confirmed no fetch-all pattern and no N+1). Activity-side archive/detail flows were exercised via the create-and-verify-in-list path rather than a separate full edit-cycle click-through (time-boxed); backend test coverage for Activity archive/status transitions is otherwise unchanged from M1.
Test data was created against a backed-up copy of the local dev database (WAL-checkpointed before copying) and fully restored afterward, including removal of the temporary `smoketest` dev account.

### Known Limitations
- Milestone 3+ (Workspace Report, bulk archive, actionable Overview cards, paginated relation dropdowns, fullscreen modal, compact one-line filter redesign, global Search default scope, favicon) not started.
- No page-size selector in the UI (fixed at 25); no numbered page buttons (Previous/Next + "Halaman X dari Y" only, per spec — avoids "puluhan tombol page").
- Ardspace's unified page reuses the same component/route pattern as Workspace but was not separately browser-verified in this session (backend endpoint and page component are module-agnostic and covered by the same automated tests).

### Deployment
Not deployed. Merged to `main` and pushed to `origin/main` after all verification gates passed; no build/deploy to any server was performed.

---

## [2026-07-13] - Workspace M1 Verification, Status Semantics, Main Sync & Cleanup

### Status Semantics (clarified)
Six Task/Activity statuses, each with a distinct label and non-overlapping meaning — a short helper text now renders under the status select in both create/edit forms so the distinction is explicit in the UI, not just in code:

| Internal | Label UI | Meaning |
|---|---|---|
| `todo` | Siap Dikerjakan | Actionable, not yet started |
| `pending` | Menunggu | Blocked on someone/something external (approval, info, dependency) |
| `doing` | Dikerjakan | Actively being worked |
| `deferred` | Tertunda | Intentionally postponed from a prior schedule/plan |
| `done` | Selesai | Finished, awaiting review/reporting |
| `archived` | Diarsipkan | Lifecycle state, not a work status — out of active workflow, kept as historical record |

### Archive Lifecycle Contract (bug found and fixed)
Archiving is the historical-record step of Capture → Organize → Execute → Complete → Report → **Archive** — it must never fabricate or wipe data. Found via browser smoke testing that `apply_lifecycle_transition()` (added in the M1 entry below) was clearing `completed_at` and the deferred-* fields on **any** non-`done`/non-`deferred` status, which incorrectly wiped `completed_at` on `done → archived`. Fixed: archiving now preserves whatever `completed_at`/`deferred_at`/`original_scheduled_date`/`rescheduled_date` were true immediately before archiving. Task/Activity lists now also hide `archived` items by default (not deleted, not hidden from filters/search — just out of the default active view), matching "not visible in active workflow by default."

### Migration Bug Found and Fixed
`add_deferred_status()`'s idempotency guard checked for the bare substring `"deferred"` in the table's CREATE SQL — but the same migration pass had already added a `deferred_at` **column**, so the guard always false-positived on that column name and permanently no-op'd the CHECK constraint rebuild. Net effect: the live dev database's `tasks`/`activities` tables never actually got `'deferred'` added to their CHECK constraint, so any attempt to set `status='deferred'` threw `IntegrityError: CHECK constraint failed`. Caught by actually exercising the status transition in a real browser session against the dev DB (not just automated tests, which used fresh schemas that didn't reproduce the ordering bug). Fixed by checking for the quoted enum literal `"'deferred'"` instead. Regression test added.

### Testing
- Backend: 194/194 passing (`pytest tests/`) — 7 new tests added for the archive contract and the migration bug.
- Frontend: typecheck clean, lint clean (0 warnings), Vitest 40/40, production build succeeds.
- **BROWSER VERIFIED** (not just automated-tested): full Task lifecycle exercised in a real browser session against the local dev server — create with Pending, Pending → Doing → Deferred (info shown: "Tertunda sejak 20 Jul 2026 — belum dijadwalkan ulang"), reschedule while still deferred ("Tertunda dari 20 Jul 2026 ke 25 Jul 2026"), Deferred → Done (`completed_at` stamped), Done → Archived (`completed_at` preserved unchanged, project/title preserved), archived item disappears from the default Task list, reappears under the Diarsipkan filter, and is findable via global Search with "Termasuk diarsipkan & selesai" checked. Console and network were clean (no errors, no failed requests beyond a benign React-double-invoke abort). Test data was created against a backed-up copy of the local dev database and the database was restored to its pre-test state afterward, including removal of the temporary `smoketest` dev account created for the login smoke test (credentials were empty on the existing `localdev` account, per owner's explicit instruction to create a new one for this purpose).
- **NOT** separately browser-verified: the equivalent Activity lifecycle (same code path via `apply_lifecycle_transition` and the same `TaskStatusBadge`/`TASK_STATUS_LABELS` components used for both entities; covered by automated backend tests instead).

### Main Synchronization
- `codex/finance-import-upload-fix` fast-forward merged into `main` (linear history, `main` was an unchanged ancestor — no conflicts, no rebase, no squash).
- `main` pushed to `origin/main`.

### Repository Cleanup
- Removed root `AGENT_HANDOFF.md`: a single-milestone (M21.4, dated 2026-06-30) scratch handoff snapshot, referenced nowhere else in the repo, fully superseded by the equivalent `PATCH_NOTES.md` entry, with directives ("do not deploy", "do not start M22") that are now stale/incorrect.
- Tracked root `AGENTS.md` (previously untracked by omission) — a legitimate cross-tool instruction file mirroring `CLAUDE.md`.
- Added `.claude/` and `/outputs/` to `.gitignore` — local dev-server launch config and scratch/output artifacts (including a `node_modules` tree from an unrelated task), neither of which is project source.
- Audited and deliberately kept: per-milestone historical docs under `docs/finance/`, `docs/web/`, `docs/migration/`, `docs/android/` (project convention of milestone completion snapshots, still potentially needed for audit); Android source and docs (out of scope this session, no evidence of obsolescence).

### Deployment
Not deployed. This session's changes are merged to `main` and pushed to `origin/main`, but no build/deploy to any server was performed or requested.

---

## [2026-07-13] - Workspace M1: Pending & Deferred (Tertunda) Lifecycle

### Data Model / Migration
- Added `'deferred'` as a distinct status value for Task and Activity, separate from the pre-existing (previously unused) `'pending'` value — `Pending` = belum dimulai/menunggu, `Deferred/Tertunda` = sengaja ditunda. Both are now selectable and filterable.
- Added nullable columns `original_scheduled_date`, `deferred_at`, `rescheduled_date`, `completed_at` to `tasks` and `activities` (additive, backward-compatible; existing rows read as NULL).
- New idempotent migration `add_deferred_status()` in `backend/app/core/migrations.py` rebuilds the CHECK constraint (SQLite requires table rebuild for constraint changes), following the existing `rebuild_status_constraint` pattern; preserves indexes and existing rows.

### Backend
- `apply_lifecycle_transition()` (`backend/app/core/helpers.py`) centralizes lifecycle bookkeeping on create/update of Task/Activity: entering `deferred` stamps `deferred_at` + records `original_scheduled_date`; a later timebox change while still deferred records `rescheduled_date`; leaving `deferred` clears those three fields; entering/leaving `done` stamps/clears `completed_at` (distinct from `updated_at`).
- Wired into `create_task`/`update_task`/`create_activity`/`update_activity` in `features/workspace/router.py`.
- `serialize_task`/`serialize_activity` now include the four new fields in every response.

### Frontend
- `TASK_STATUS_LABELS`/`TASK_STATUS_OPTIONS` (`web/src/pages/domainUtils.tsx`) now include `pending` ("Pending") and `deferred` ("Tertunda") — automatically available in create/edit forms, filters, and badges since all reuse this shared source.
- New `DeferredInfo` component renders "Tertunda dari X ke Y" or "Tertunda sejak X — belum dijadwalkan ulang" — used in `WorkspaceOverview.tsx`'s "Tertunda" section (now filtered on `status === 'deferred'` instead of the old ad-hoc `todo|doing|pending` bucket) and in `TaskDetail.tsx`/`ActivityDetail.tsx`.
- `Task`/`Activity` TypeScript types extended with the four new read-only fields; `tasksApi`/`activitiesApi` create/update payload types explicitly exclude them (server-managed only).

### Testing
- Backend: 8 new tests in `tests/test_workspace.py` (pending create/filter for Task and Activity, deferred lifecycle incl. reschedule and status-exit clearing, completed_at set/clear, pre-migration record backward compatibility) + `tests/test_migrations.py` (2 tests: constraint rebuild correctness and idempotency on a standalone legacy SQLite file). 187/187 backend tests passing (up from 179).
- Frontend: new `domainUtils.test.tsx` (5 tests for `DeferredInfo` and status taxonomy); updated `ActivityForm.test.tsx` fixture with the new fields. 38/38 Vitest tests passing (up from 33).

### Verification
- Backend pytest: 187 passed. Frontend typecheck (`tsc -b`): clean. Frontend lint: 0 warnings. Frontend Vitest: 38 passed. Frontend production build: succeeded.
- Not yet done: Milestones 2–9 (unified Task & Activity page, actionable Overview clicks, Workspace Report, bulk archive, dropdown pagination, fullscreen modal, compact filter toolbar, global Search default scope, favicon) — scoped as follow-up work per the phased implementation order.
- Not deployed — this is local/branch-only work pending further milestones before a production push.

---

## [2026-07-01] - Workspace Activity Category Selector

### Bugfix
- Added the required Workspace category selector to the React activity create/edit form
- Activity create now submits the selected `category_id`; edit preselects and preserves the existing category unless changed
- Missing category is blocked in-form with a focused field-level validation message

### Testing
- Added `ActivityForm` tests for selector rendering, missing-category validation, create payload, successful create, and edit category preservation
- Verified frontend typecheck, lint, Vitest, and backend regression

---

## [2026-07-01] - Make React SPA Default UI

### Routing
- Changed `GET /` from the legacy Jinja dashboard to a `303` redirect to `/app`
- Updated successful legacy login redirects to land on `/app`
- Retained `/login` and public notes templates for temporary auth/public compatibility

---

## [2026-06-30] - M21.4: Docker Readiness & Production Preparation

### Deployment
- Added production Docker packaging with React/Vite multi-stage build and FastAPI runtime image
- Updated production Compose to use repository-root build context, named data/uploads volumes, optional backup mount, healthcheck, restart policy, and log rotation
- Hardened root and backend Docker ignore rules to exclude secrets, databases, uploads, backups, scratch, exports, caches, and build outputs
- Added `.env.production.example` with documented production settings and no real secrets
- Added deployment runbooks for Docker production, backup/restore, rollback, and readiness

### Security / Config
- Added configurable `COOKIE_SAMESITE`
- Added optional stable `ENCRYPTION_KEY` while preserving existing `APP_SECRET_KEY` encryption compatibility when blank
- Expanded `/health` to verify database reachability and built SPA availability

---

## [2026-06-30] — M21.3: Branch Consolidation

### 🏗️ Chore
- Confirmed `feature/web-redesign-prep` is the unified integration branch — all 10 Android feature branches (M1–M11) are linear ancestors; no merge required
- Created rollback tag `legacy/pre-redesign-main` on `main` (commit `9748117`)
- Updated `backend/.env` `DATABASE_PATH` and `UPLOAD_DIR` to use worktree-local `backend/data/` paths (removed `source/` path per owner decision)
- Full regression passed: 176/176 backend tests, TypeScript build clean, backend compiles clean

---

## [2026-06-30] — M21.2: Workspace Screening & Repository Structure Simplification

### 🏗️ Chore
- Renamed `source/` → `backend/` via `git mv` (93 files, tracked as renames)
- Updated all internal references: `web/vite.config.ts`, `.gitignore`, `.agents/`, `docs/`, `README.md`
- Moved `favicon/` → `design/favicon/`; added `design/stitch/web/` to tracking
- Created `docs/repository/REPOSITORY_STRUCTURE.md` with full directory tree and rename history
- 133 files changed, 2431 insertions — commit `73a69b2`

---

## [2026-06-30] — M21.1: Fine-Tuning & Release Readiness Cleanup

### 🏗️ Feature / Bugfix
- Quick Capture AI retry: max 3 attempts, input preserved on error, attempts reset on close
- Finance sample import CSV: `web/public/finance-import-sample.csv` + download link in ImportPage
- Ardnotes Note/Blog tabs: Semua/Notes/Blog with different column sets and visibility filter
- Worknowledge preview shortcut: Eye icon for `previewable` assets
- Task date filters: Hari Ini/Minggu Ini/Bulan Ini/Custom/Semua scope selector
- Activity date filters: same pattern as tasks
- Finance transaction date filters: scope selector + custom date range
- Fixed pre-existing `item.name` bug in `Dashboard.tsx` (property doesn't exist on `TimeboxItem`)
- Removed unused `import React` in `domainUtils.tsx`
- Commit `bfcd026`

---

## [2026-06-29] — M16: Finance Backend Implementation

### 💰 Finance Models
- 5 new SQLAlchemy models ditambahkan ke `backend/app/models.py`: `Account`, `FinanceCategory`, `Transaction`, `ImportBatch`, `ImportBatchRow`
- Tabel dibuat otomatis oleh `Base.metadata.create_all()` (tidak perlu migrasi terpisah)
- `Transaction` memiliki self-referential FK `linked_transaction_id` untuk transfer dan reimbursement

### 🔌 Finance API — 19 Endpoints
- Base prefix: `/api/ardfinance/`
- Account CRUD + archive (5), Category CRUD + archive (4), Transaction CRUD + soft-delete (5), Summary (1), Import preview/commit/list/detail (4)
- Semua write endpoint menggunakan `require_csrf` dependency (auth + CSRF sekaligus)
- Transfer atomik: 2 linked transaction rows dibuat sekaligus
- Status transition rules enforced: pending→settled/cancelled, settled→cancelled, reimbursed/cancelled immutable
- Balance formula: `initial_balance + settled_income - settled_expense`
- Summary mengecualikan transfer dan cancelled; only settled/reimbursed dihitung

### 📥 Import Pipeline
- `import_parser.py`: parses legacy format (uuid, date DD/MM/YYYY atau ISO, type EXPENSE/INCOME, flow_type REAL/CASHFLOW, amount Rp/IDR)
- CASHFLOW rows → `purpose=reimbursable, status=pending` dengan warning
- Preview endpoint: cek duplikat, flag CASHFLOW, identifikasi kategori baru — tanpa menulis ke DB
- Commit endpoint: atomic insert, skip duplikat by external_id, auto-create categories, audit trail di ImportBatchRow

### ✅ Verification
- AUTOMATED TESTED: 40/40 Finance tests PASS
- Full suite: 133/133 PASS (tidak ada regresi)
- Files: `schemas.py`, `service.py`, `import_parser.py`, `router.py` (mengganti stub), `tests/test_finance.py`
- Dokumentasi: `docs/finance/M16_FINANCE_BACKEND.md`

---

## [2026-06-29] — M15: React + Vite + TypeScript Web Foundation

### ⚛️ Frontend Foundation
- Workspace baru `web/` dibuat: React 18 + Vite 5 + TypeScript (strict) + React Router v6
- Design tokens terpusat di `web/src/tokens.css` (CSS custom properties, 8px rhythm, Inter font, pastel palette)
- Shared components: Button, Badge, Input, Select, Tabs, Table, EmptyState, Skeleton, ErrorState, Modal, Drawer, Toast
- App shell: Sidebar (240px / 64px collapsed), Header (search placeholder, quick capture, profile), AppShell layout
- Typed API client (`web/src/api/client.ts`): credentials:include, CSRF header, 401 handling, AbortSignal support
- Bootstrap/session layer (`SessionContext.tsx`): loading/authenticated/unauthorized/error states
- Finance Transactions PoC (`/app/finance`): fixture data, filter bar, bulk selection, table, pagination, IDR formatting
- Placeholder routes untuk semua modul yang belum dimigrasi
- Dokumentasi lengkap: `docs/web/M15_FRONTEND_FOUNDATION.md`

### 🔌 FastAPI Integration
- `backend/app/main.py` ditambahkan route `GET /app` dan `GET /app/{path:path}` untuk serve React SPA
- SPA route memerlukan session cookie; redirect ke `/login` jika tidak terautentikasi
- Build output di `backend/app/static/web-app/` dilayani oleh StaticFiles mount yang sudah ada di `/static/`
- Existing routes (`/`, `/api/*`, `/notes/*`, `/login`) tidak terpengaruh sama sekali

### ✅ Verification
- TypeScript: 0 errors
- ESLint: 0 errors, 0 warnings
- Vite build: PASS (index.html 0.69kB, JS 201kB, CSS 21kB)
- Python compileall: PASS
- Python pytest: 93/93 PASS
- Browser verification: NOT PERFORMED (no live server access in this session)

### 📦 gitignore
- `web/node_modules/`, `web/dist/`, `backend/app/static/web-app/` ditambahkan ke `.gitignore`

---

## [2026-06-27] — Refactoring & Setup Lokal

### 🏗️ Refactoring Monolith → Feature-Based Architecture
- `main.py` dipecah dari 2.400+ baris menjadi 227 baris bersih
- Semua domain bisnis diisolasi ke `app/features/` (8 modul: ai, ardfinance, ardspace, backup, files, notes, tools, workspace)
- Modul fondasi dipindahkan ke `app/core/` (10 file: auth, config, crypto, database, attachments, helpers, migrations, schemas, serializers)
- Test suite diperbarui: 18/18 tests passed ✅

### 🔧 Bugfix
- `publish_image_webhook_url` tidak pernah terisi saat user menyimpan settings → diperbaiki di `app/features/ai/router.py` agar otomatis menyalin nilai dari `publish_content_webhook_url`

### 🏷️ Rename: kendali → paralife-ai
- Semua referensi nama lama `kendali` diubah menjadi `paralife-ai`
- Cookie session: `kendali_session` → `paralife_ai_session`
- Database file: `kendali.db` → `paralife-ai.db`
- Prefix file backup: `kendali-*` → `paralife-ai-*`
- `.env.example` diperbarui

### 📦 Setup Environment Lokal
- File `.env` dibuat di `backend/.env` dengan `APP_SECRET_KEY`, `DATABASE_PATH`, `UPLOAD_DIR`
- Database lokal `paralife-ai.db` di-generate otomatis saat server pertama kali dijalankan
- Dummy data di-seed: 5 project, 30 task, 50 activity, 10 data per entitas lainnya
- File fisik dummy (10 `.txt` + 10 `.pdf`) dibuat di `backend/data/uploads/`

### 📚 Dokumentasi .agents
- `AGENTS.md` ditulis ulang dengan state environment aktual
- `rules/architecture.md`, `rules/tech-stack.md`, `rules/data-handling.md` diperbarui
- 5 skills dibuat: `feature-development`, `database-schema`, `n8n-integration`, `testing`, `pusher`

---

*Format entri baru:*
```
## [YYYY-MM-DD] — Judul Singkat

### Kategori (🏗️ Feature / 🔧 Bugfix / 🏷️ Chore / 📚 Docs / 🚀 Deploy)
- Deskripsi perubahan
- File yang diubah: `path/ke/file.py`
- Jika bugfix: sebutkan root cause dan solusinya
```

## [2026-06-27] ??? UI Fixes & Cache Busting v1.2

### ?? Bugfix
- Memperbaiki layout \Routine-card\ di mobile yang sebelumnya hanya membentang 50% menjadi lebar penuh (\width: 100%\) menggunakan \lex-direction: column\.
- Meratakan antarmuka Custom Select di Focus Timer. Teks pilihan kini rata tengah absolut (memakai trik penyeimbang CSS \::before 16px\), sementara daftar opsi *dropdown* (saat terbuka) tetap rata kiri.
- Menyelaraskan lencana "Status" pada \Today Schedule & Workload\ menjadi cetak tebal murni (\<b>\), mengikuti saudara statistiknya. Khusus status "Berat" menggunakan warna merah.
- Memasukkan lencana "Skor Minggu Ini" ke dalam pilar susunan *Grid Stats* \Routine Monitor\ (sebanyak 5 kotak) agar selaras dengan indikator lainnya, meninggalkan letak awalnya di tajuk (*header*).
- File yang diubah: \backend/app/static/app-v1.2.js\, \backend/app/static/app-v1.2.css\

### ?? Deploy / Chore
- Memecahkan masalah ralat pembaharuan aset di *production* akibat tembolok (*cache*) agresif dari peladen/peramban.
- **Solusi (Hard Versioning)**: Memperbarui nama file secara fisik ke **v1.2** dan memperbarui penautan di kerangka dasar HTML.
- **Aset diganti nama**:
  - \backend/app/static/app-v1.1.css\ ? \backend/app/static/app-v1.2.css\
  - \backend/app/static/app-v1.1.js\ ? \backend/app/static/app-v1.2.js\
- **File yang diubah**: \backend/app/templates/dashboard.html\ (Pembaruan tautan rujukan dan pembobol cache \?v=v1.2\).
## [2026-07-09] — Deploy Finance Import Upload Fix

### 🚀 Deploy
- Ringkasan perubahan yang di-deploy: backend Finance import preview sekarang menerima upload CSV/XLSX/XLSM dari Web UI; XLSX memakai sheet `finance_import` jika ada; sample CSV dan dokumentasi format import diperbarui.
- Branch/commit production: `codex/finance-import-upload-fix` @ `7db3cd5`.
- Backup DB: `/app/data/backup-pre-deploy-2026-07-09.db` ✅
- Migrasi schema: Tidak ada perubahan schema. Cek migrasi lokal: `ensure_lightweight_migrations()` tersedia; SOP lama `run_migrations()` tidak ada di kode saat ini.
- Test hasil lokal: 179/179 passed ✅
- Build production: Docker image `paralife-ai:production` rebuilt dengan dependency `openpyxl==3.1.5` ✅
- Health check production: `http://127.0.0.1:8380/health` → `{"status":"ok","database":"ok","static":"ok"}` ✅
- Catatan: perubahan lokal server `backend/compose.yaml` untuk network `proxy-net` dipertahankan dan tidak di-commit ke branch.
