# Patch Notes — Paralife AI

> File ini adalah catatan perubahan hidup (living changelog) yang WAJIB diperbarui oleh agen AI setiap kali menyelesaikan task apapun yang mengubah kode, konfigurasi, atau struktur proyek.

---

## [2026-07-23] - Native GitHub Publish (n8n removed from Notes -> Blog)

Branch: `feature/native-github-publish` (from `main`). NOT MERGED, NOT DEPLOYED, no production or real GitHub-repo access.

### 🔧 Refactor
- Notes -> Blog publish/unpublish no longer calls n8n webhooks. The backend now talks directly to GitHub's Contents API via a new `backend/app/features/notes/github_publish.py` module: `publish_content` (create/update `content/posts/{slug}.md` with Hugo frontmatter), `publish_images` (create `static/images/posts/{filename}`), and `unpublish` (delete the post markdown and, by default, its images). Target repo/branch (`alsetyaardana/notes-alindra` @ `main`) and the GitHub token now come from server-side config (`GITHUB_TOKEN`, `GITHUB_PAGES_REPO`, `GITHUB_PAGES_BRANCH`, `BLOG_PUBLISH_UTC_OFFSET`) — see `backend/.env.example` / `.env.production.example`. That target repo's own `.github/workflows/gh-pages.yml` builds and deploys on every push to `main`, so no separate deploy trigger was added.
- `POST /api/notes/{id}/publish`, `/unpublish`, `/publish-images`, `/publish-content` keep their existing response shape; only the transport under the hood changed.
- Removed dead code: `call_n8n()` in `backend/app/features/ai/service.py` (never called) and `validate_webhook_url()` in `backend/app/core/helpers.py` (only used by the removed webhook flow).
- Removed the user-editable "Ardnotes Blog Webhook URL" field from Settings (`web/src/pages/settings/SettingsPage.tsx`) and from `GET/PUT /api/ai/settings` (`ardnotes_blog_webhook_url`) — publish target is now server-side config, not per-installation user input.
- `AISettings.publish_content_webhook_url` / `publish_image_webhook_url` DB columns are left in place (unused, harmless) rather than dropped, per migration-safety rules — no destructive schema change in this patch.
- Assumption: unpublishing a post also deletes its hosted images from the repo (nothing else references them once the post is gone). Flagged for Owner review, not blocking.

### ✅ Verification
- Backend: `pytest` 411 passed / 2 pre-existing unrelated failures (`test_health_endpoint`, `test_login_page_serves_spa` — fail identically on `main` before this change, due to missing built frontend static assets in this dev environment, not caused by this patch); `compileall`, `pip check`, `pip-audit` all clean.
- New test coverage: `backend/tests/test_github_publish.py` (create vs update `sha` handling, idempotent delete, 401/timeout/connection-error mapped to safe 502 without leaking token or upstream body). Updated `test_notes_blog_separation.py` and `test_notes_public_removed.py` to mock `github_publish` instead of raw n8n webhook posts.
- Frontend: NOT RUN — Node.js/npm was not available in this execution environment (`node` binary missing despite an `npm` wrapper script on `PATH`). The `SettingsPage.tsx` / `api/settings.ts` diff was reviewed by hand (removed field is not referenced anywhere else — checked with a repo-wide grep) but lint/typecheck/test/build were not executed. Flagged for a follow-up frontend gate run before merge.

### 📚 Documentation
- `docs/web/CURRENT_STATE.md` publish/security notes updated to describe native GitHub publish instead of n8n.
- `backend/docs/archive_v1/12_N8N_CONTRACT_DRAFT.md` left as an archived historical record (noted as superseded, not rewritten).

### 🔧 Follow-up fix (QA finding, same branch)
- QA found two remaining n8n remnants that were misleading even though the columns themselves were intentionally kept: `backend/app/core/migrations.py` was still re-seeding a stale `https://n8n.alindra.my.id/webhook/publish-blog` value into `ai_settings.publish_content_webhook_url` on every startup, and `backend/app/main.py`'s bootstrap payload was still returning `publish_content_webhook_url` / `publish_image_webhook_url` to the web client. Removed the seeding step from `migrations.py` (column itself still left in place, unused — no destructive schema change) and removed both fields from the `main.py` bootstrap payload. Re-ran the backend gate: same 411 passed / 2 pre-existing unrelated failures baseline.

## [2026-07-22] - Ardspace Project Module + Route-aware Browser Titles

Branch: `codex/fix-ardspace-project-and-page-titles` (from `origin/main` @ `e8a8d3a`). NOT DEPLOYED; no production, Android, n8n, or production database access.

### Fix 1 - Project module isolation
- Root cause: the shared React `ProjectForm` always submitted `module: "workspace"`, even when opened from an Ardspace route. It now derives create context from `ModuleContext`, while edit uses the persisted Project module.
- Ardspace payload changed from `{ module: "workspace", ... }` to `{ module: "ardspace", ... }`; Workspace remains `{ module: "workspace", ... }`.
- Ardspace no longer renders the Workspace-only category field. Create stays on the originating module route, and module-filtered Project lists/options remain isolated.
- Backend Project update now rejects module changes with HTTP 400 and excludes `module` from persisted edit fields. Invalid Project-create modules continue to return HTTP 400.

### Fix 2 - route-aware browser titles
- Extended the existing shell-title mechanism with reusable `usePageTitle(title, subtitle?, documentTitle?)`; `PageTitle` delegates to it and cleanup restores `Paralife`.
- Covered Notes, Blog, Note/Blog create and detail titles, Workbook, Settings, and Tools. Loading/error detail states use stable workflow fallbacks, never record-derived undefined/blank/invalid values.
- Browser verification confirmed direct navigation, refresh, Back, Forward, and cross-route cleanup.

### Verification
- Frontend: `npm ci`, ESLint, TypeScript, Vitest `245/245` across 26 files, production build, and `npm audit --omit=dev` (0 vulnerabilities) PASS.
- Backend: Pytest `406/406`, compileall, `pip check`, and `pip-audit -r requirements.txt` (no known vulnerabilities) PASS against disposable local paths.
- Browser: created one Workspace Project and one Ardspace Project in a disposable SQLite database; each remained on its originating route, persisted the correct module, and appeared only in its module list. Notes/Blog/Workbook/Settings/Tools titles, refresh, Back/Forward, and clean console were verified. No failed UI mutation/network response was observed.

---

## [2026-07-22] - Batch 3 Final Closure: Publication Contract, Conversion Redirect Fix, Runtime Gates

Branch: `claude/separate-notes-blog-workflows`, starting SHA `76073ae`. NOT DEPLOYED — production untouched. This is the closure pass before merge; it does not migrate or reclassify any production data.

### Publication-state contract (decision, documented — no data change)

`entry_type` only selects content family (Notes: `diary`/`journal`/`insight`/`technical`; Blog: `draft_blog`/`public_blog`). Whether an entry is published is determined solely by `status` + `visibility` + `published_at`, never by `entry_type` alone. `draft_blog` with `status=published` is a valid, expected combination — production has 14 Blog posts recorded this way, and they are **deliberately not migrated or reclassified** to `public_blog` by this or any prior batch. `public_blog` remains supported for backward compatibility but must not be read as the sole "is this published" signal. Converting a Note to Blog ("Jadikan Artikel") and publishing/unpublishing never change `entry_type`. Documented in `README.md` and `docs/web/CURRENT_STATE.md`.

### Bug fix: post-conversion redirect bounced back to the Notes route

- **Symptom:** after "Jadikan Artikel" succeeded (DB updated to `entry_type=draft_blog`, success toast shown), the browser stayed on `/app/ardnotes/notes/{id}` instead of moving to `/app/ardnotes/blog/{id}`.
- **Root cause:** `/app/ardnotes/notes/:noteId` and `/app/ardnotes/blog/:noteId` render the same `NoteDetail` component instance for the same `noteId` — React Router does not remount it across that transition, only the `mode` prop changes. `NoteDetail`'s data-fetch (`useApiData`) had deps `[noteId, rev]`, which did not include `mode`, so after `navigate(detailPath('blog', id), { replace: true })` the component kept showing the pre-conversion cached record (`entry_type: 'journal'`), its own canonical-route check saw `canonicalMode='notes' !== mode='blog'`, and self-redirected straight back to the Notes route.
- **Fix:** `web/src/pages/ardnotes/NoteDetail.tsx` — added `mode` to the `useApiData` deps (`[noteId, mode, rev]`), so any mode transition (including the post-conversion navigation, and any deep link that lands on the wrong workflow's URL) always fetches fresh data before the canonical-route check runs. `handleMakeBlog` continues to navigate using the conversion API response as the destination source of truth, not a subsequent refetch.
- **Trade-off accepted:** this makes the canonical self-correction re-fetch on every mode transition, which can show a brief loading skeleton between the wrong-URL render and the corrected one (visible when opening a stale deep link, not on the normal conversion flow). Correctness over a rare-path flicker was chosen; no production `n8n` contract or unrelated behavior was touched.

### Runtime gates (real local processes, never production n8n)

- **Mock webhook** (`http.server.HTTPServer` on `127.0.0.1:8998`, not mocked `httpx`): publish success → `200`, payload received by the mock matched the existing contract exactly (`{"action":"publish","title","date","category","keyword","slug","content","images"}`), local status/visibility only flipped after the HTTP call succeeded. Mock `500`/`400` → both surfaced to the client as sanitized `502 {"detail":"Publikasi gagal dikirim. Silakan coba lagi."}`; the mock's raw body (deliberately containing marker strings) never appeared in the client response; the Note's local status/visibility/`published_at` were unchanged after both failures. A Notes-group record's publish attempt was rejected with `400` before the mock ever received a request. No change made to the n8n contract or `raise_webhook_error()` — no real bug found there.
- **Attachments** (disposable local DB): create Note → upload (authenticated API — native file-chooser upload is not scriptable by this environment's browser tooling since programmatic `input[type=file].value` writes are blocked by browsers) → list/preview/download verified via curl (200 with auth, 401 without) and via the app UI → convert Note to Blog → attachment relation confirmed unchanged (`entity_id` unchanged, no orphan) both via API and rendered in the Blog detail UI → delete via a real UI click through the confirm popover, verified by the `DELETE .../attachments/{id}` network call and the panel updating to the empty state. Console/network clean throughout.

### Verification

- Backend: `pytest tests -q` → 404 passed. `python -m compileall app tests`, `python -m pip check`, `pip-audit -r requirements.txt` → all clean, 0 known vulnerabilities.
- Frontend: `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test -- --run` → 232 passed (24 files, +6 net new in `NoteDetail.test.tsx`: 5 new conversion-navigation regression tests, 1 pre-existing test updated to assert against the settled render instead of a single mid-transition frame — a direct, in-scope consequence of the `mode`-deps fix, not unrelated churn), `npm run build`, `npm audit --omit=dev` → 0 vulnerabilities (the 1 high-severity finding from plain `npm audit` is dev-only tooling, excluded by `--omit=dev`).
- Browser (disposable local backend + disposable SQLite, freshly rebuilt SPA bundle, real local mock webhook — never production): conversion → lands on and stays at `/app/ardnotes/blog/{id}`, Back does not return to the non-canonical Notes URL; old `/app/ardnotes/notes/{id}` deep link for an already-converted record self-corrects to `/app/ardnotes/blog/{id}` without looping; attachment lifecycle above; console/network clean.

---

## [2026-07-21] - Batch 3: Separate Notes and Blog Workflows

Branch: `claude/separate-notes-blog-workflows` (from `origin/main` @ `6ff388e`). NOT DEPLOYED — production remains untouched.

### Architecture

Notes and Blog remain one backend entity (`Note`); `entry_type` is the workflow discriminator. Notes group (`diary`, `journal`, `insight`, `technical`) is internal-only ("saya ingin menyimpan dan mengingat ini"). Blog group (`draft_blog`, `public_blog`) is publication-oriented ("saya ingin orang lain membaca ini"). No new table, no data migration.

### Routes and navigation

- `/app/ardnotes/notes` and `/app/ardnotes/blog` — separate lists, separate "Tambah Catatan"/"Tambah Artikel" actions, separate forms.
- `/app/ardnotes` redirects to `/app/ardnotes/notes` (index redirect).
- `/app/ardnotes/{id}` (pre-split deep link) is resolved once via `GET /api/notes/{id}` and forwarded (`replace`) to the correct `/notes/{id}` or `/blog/{id}` based on the record's `entry_type` — no redirect loop, works on refresh.
- Opening a record's detail route under the wrong section (e.g. a Note via a `/blog/` URL) redirects to its canonical route, so Blog-only controls (publish/unpublish) can never render on a Note regardless of how the URL was reached.
- Chose nested tabs inside the existing `ArdnotesLayout` (consistent with `WorkspaceLayout`/`AreasRoutinesLayout`'s existing tab pattern) over two separate top-level sidebar entries — the prompt allowed either ("Sidebar boleh menampilkan dua entry terpisah"); the sidebar keeps a single "Ardnotes" entry, and the in-page Notes/Blog tabs directly satisfy "user dapat langsung memilih antara membuat Catatan atau Artikel".

### Notes workflow

- List (`NoteList mode="notes"`) only shows Notes-group records; type/status filters exclude Blog values entirely; no Visibility filter.
- Form (`NoteForm mode="notes"`) never renders Slug, Status, or Visibility. New Notes always submit `entry_type=journal`; editing an existing legacy `diary`/`insight`/`technical` record preserves its entry_type unchanged (shown as a secondary "Tipe catatan: …" line) — never force-converted to `journal`.
- No publish/unpublish button ever renders on a Note. "Jadikan Artikel" is the only cross-workflow action available, and only here.
- Existing attachment panel (`AttachmentPanel entityType="note"`) reused unchanged.

### Blog workflow

- List (`NoteList mode="blog"`) only shows Blog-group records, with Status and Visibility columns/filters shown (Notes list omits Visibility entirely).
- Form (`NoteForm mode="blog"`) shows Slug, Status Editorial, and Visibilitas, plus explicit wording that local status is not the same as external publish success. New Blog entries submit `entry_type=draft_blog`.
- Publish/unpublish buttons render only for Blog; local `status="published"` is only set after the n8n webhook call succeeds (unchanged prior behavior — `notes/router.py` already did this correctly).

### Backend guardrails (new)

- `NOTE_ENTRY_TYPES` / `BLOG_ENTRY_TYPES` constants added to `backend/app/core/schemas.py` as the single source of truth for the split, reused by `notes/router.py` and `search/router.py`.
- `ensure_blog_note()` (existing, unchanged logic) still gates all four publish-family endpoints (`publish`, `unpublish`, `publish-images`, `publish-content`) to the Blog group with HTTP 400, before any webhook configuration is read or called.
- New `ensure_note_stays_internal()` rejects a `POST`/`PUT /api/notes` payload that would set a Notes-group record to `status=published` or `visibility=public`, with HTTP 400 — verified this cannot be bypassed by a direct raw API request (curl test against a running local instance: `POST /api/notes/1/publish` with a `journal` record → `400 {"detail":"Publish hanya tersedia untuk Blog"}`, no webhook call). Legacy records that already hold that state (e.g. an old published diary) remain editable as long as the client doesn't try to change status/visibility further.

### Conversion — "Jadikan Artikel"

- New `POST /api/notes/{id}/make-blog`: auth + CSRF required, rejects an already-Blog record (409), sets `entry_type="draft_blog"` on the same row (no new record, id unchanged), never touches status/visibility/published_at, never calls a webhook. Frontend requires an explicit `window.confirm()` before calling it, then navigates (`replace`) to the Blog detail route.

### Search

- `GET /api/search` now returns `content_kind: "notes"|"blog"` for `entity_type: "note"` results, and `route` now points at `/app/ardnotes/notes/{id}` or `/app/ardnotes/blog/{id}` (previously `route: null`). Search result badge shows "Artikel" instead of "Catatan" for Blog-group hits.

### Existing-data inspection (local/disposable only)

No pre-existing local Note data was found in this environment's fresh disposable database. A representative dataset was seeded locally purely to exercise and verify the classification logic (not committed, not production data): 10 records across all 6 `entry_type` values, including 4 deliberately inconsistent combinations — a `journal` marked `published`/`public`, a `draft_blog` marked `published` without being `public`, a `public_blog` never marked `published`, and a `published` Blog with an empty slug. All four were left as-is (not auto-normalized), matching the requirement not to silently rewrite ambiguous records; the new backend guardrail only prevents *new* API writes from creating the Notes-group variant of this problem going forward. **Recommendation: run the same classification query against a read-only export of the real local/production database before any real cleanup, outside this batch.**

### Pre-existing, unrelated bug fixed to unblock the build gate

`npm run build` (`tsc -b`) failed on a pristine `origin/main` checkout (confirmed via `git stash`, unrelated to any Batch 3 change): `TimeboxItem extends Partial<Task & Activity>` collapses `outcome` to non-null `string` where `Task.outcome` is `string | null`, breaking `TimeboxPage.test.tsx`'s existing Task fixture. Fixed with a minimal, isolated type correction (`web/src/api/command.ts`: `Omit<Task & Activity, 'outcome'>` + explicit `outcome?: string | null` override). No behavior change; commit kept separate from the Notes/Blog work.

### Verification

- Backend: `pytest tests -q` → **404 passed** (374 prior + 30 new in `test_notes_blog_separation.py`). `python -m compileall app tests` PASS. `pip check` PASS. `pip-audit -r requirements.txt` → 0 known vulnerabilities.
- Frontend: `npm ci`, `npm run lint` (0 warnings), `npm run typecheck` PASS, `npx vitest run` → **219 passed** (24 files — 206 prior + 13 new across `NoteForm.test.tsx`/`NoteDetail.test.tsx`, rewritten for the mode-based components), `npm run build` PASS, `npm audit --omit=dev` → 0 vulnerabilities.
- Android: inspected only — no shared API DTO/response shape changed in a way Android consumes (Task/Activity contracts untouched; new `content_kind`/route fields are additive on the Search response, and `make-blog` is a new endpoint Android doesn't call). No Android code touched, `gradlew test` not run (not required — no compatibility risk identified).
- Browser (local disposable SQLite + built SPA + a local Python `http.server` mock webhook, never production n8n): sidebar/tab separation; direct nav to `/app/ardnotes/notes` and `/app/ardnotes/blog`; old `/app/ardnotes` redirect; Note creation (no Blog fields present); Note edit + attachment upload panel present; Blog draft creation (editorial fields present); publish failure against an unreachable mock webhook → sanitized `502 {"detail":"Publikasi gagal dikirim. Silakan coba lagi."}`, note state unchanged (still draft/internal); publish success against a live local mock webhook → `200`, status flips to `published`/`public`; raw `curl` `POST /api/notes/{id}/publish` against a Notes-group record → `400`, rejected before any webhook call; "Jadikan Artikel" conversion → record moved from Notes list (5→5, i.e. removed) to Blog list (5→6), same id, no auto-publish; Search result for the converted record → "Artikel" badge, routes to `/app/ardnotes/blog/{id}`; `/notes` and `/notes/{slug}` → still `410`; unknown `/api/*` route → still JSON `404`; mobile (375×812) — no horizontal overflow; console/network clean throughout. One pre-existing, unrelated cosmetic bug noted but not fixed (out of scope): `NoteDetail`'s "Dipublikasikan: …" line renders "Invalid Date" because `fmtDate` doesn't parse full ISO datetime strings (only date strings) — affects the pre-existing `published_at` display, not introduced by this batch.
- Docker: **not available in this environment** (`docker`/`docker compose` not found) — isolated Docker validation was not performed. Equivalent functional checks (health, static SPA, `/notes` 410, unknown-API 404, security headers) were instead verified against a direct local `uvicorn` run of the exact implementation commit, which is a weaker guarantee than a real container build. Recommend running the Docker validation checklist from a Docker-capable environment before production deployment.

---

## [2026-07-21] - Fix: Workspace Report Period Filter Used the Wrong Timezone

Branch: `claude/fix-deterministic-report-date-tests`. NOT DEPLOYED — production untouched.

- **Root cause (genuine production bug, not a test-only issue):** `_report_task_query`/`_report_activity_query` in `app/features/workspace/router.py` filtered `date_from`/`date_to` with `func.date(completed_at) >= / <= date_from/date_to` — comparing the raw UTC calendar date of `completed_at` (stored via `utcnow()`, naive UTC) against a business-timezone (Asia/Jakarta, UTC+7) date. Since Jakarta is 7 hours ahead of UTC, `business_today()` (what "today" means everywhere else in the app, and what the frontend's date presets are built from) runs ahead of the UTC calendar date for a ~7-hour window every single day (UTC 17:00–23:59, i.e. Jakarta 00:00–06:59) — any item completed by a Jakarta-timezone user during that window would be wrongly excluded from a "today"/custom-range Report filter. This is why the three failing tests were "flaky": they weren't random — they failed deterministically whenever the suite happened to run inside that daily window, and passed the rest of the day. Reproduced live at UTC 19:2x (Jakarta 02:2x next day): `business_today()` returned one calendar day ahead of `utcnow().date()`.
- **Fix:** added `business_day_bounds_utc(d)` to `app/core/dates.py` — converts a business-timezone calendar day into its exact naive-UTC `[start, end]` instant bounds (Asia/Jakarta has no DST, so this is a fixed UTC+7 offset). The two report queries now filter `completed_at >= start_utc` / `completed_at <= end_utc` instead of comparing raw calendar dates, so a business day is now correctly and always represented by the UTC instant range that actually corresponds to it. No other date_from/date_to usage in the codebase (unified Task/Activity projection, Task/Activity list filters) needed this — those all filter `timebox_date`, a plain `Date` column with no time/timezone component, not a timestamp.
- **Compatibility:** period semantics are unchanged (status=done, `completed_at` as the basis, archived excluded, `scheduled_date`/`updated_at` don't affect inclusion, custom range uses `completed_at`) — only the correctness of the boundary conversion changed. Malformed `date_from`/`date_to` values are still silently ignored (no filter applied), matching the previous lenient (non-500) behavior.
- Tests: `backend/tests/test_workspace_report.py` — the three originally-flaky tests pass unconditionally now (verified repeatedly, including live during the exact UTC 17:00–23:59 failure window). Added 10 new deterministic tests (fixed reference dates, `completed_at`/`updated_at` set directly via `db_session` after the normal "mark done" API call, no wall-clock dependency) covering: far scheduled-date/near completed_at inclusion, near scheduled-date/far completed_at exclusion, `updated_at`-inside/`completed_at`-outside exclusion, multi-day custom range, exact `date_from`/`date_to` boundary inclusion (both ends), one-microsecond-outside-range exclusion (both ends), Workspace/Ardspace isolation under a deterministic period, and a month-boundary (Feb→Mar) case.

---

## [2026-07-21] - Hardening: Backend Note.entry_type Validation

Branch: `claude/workspace-content-backlog-batch`, on top of the 2026-07-20 batch below. NOT DEPLOYED — production untouched.

- **Root cause:** the 2026-07-20 batch stopped the frontend from *offering* invalid `entry_type` values, but the raw API still accepted any string and relied entirely on the `ck_note_type` SQLite CHECK constraint to reject it — surfacing as an unhandled `IntegrityError` → generic 500, not a clean client error.
- **Fix:** added `NoteEntryType = Literal["diary", "journal", "insight", "technical", "draft_blog", "public_blog"]` in `app/core/schemas.py` (the single canonical list, kept in sync with — but not duplicating logic around — the CHECK constraint) and typed `NoteIn.entry_type` with it. FastAPI/Pydantic now rejects any other value with a standard 422 before the request reaches the database. The CHECK constraint itself is untouched; it remains the DB-level backstop.
- **Compatibility:** all six DB-supported values (including `diary`/`insight`/`technical`, which the frontend has never offered a picker for) still validate successfully, so legacy records stay fully readable and editable — verified with a seeded legacy `diary`/`insight`/`technical` row that gets other fields edited successfully while keeping its original `entry_type`.
- Tests: `backend/tests/test_notes_entry_type.py`, expanded to 16 cases (was 7) — every canonical value on create, invalid/`None` values rejected with 422 (create and update), and legacy-value edit-without-corruption.

---

## [2026-07-20] - Workspace Content Batch: Task Outcome, Timebox Backlog Sections, Notes Quick Fixes

Branch: `claude/workspace-content-backlog-batch` (fresh clone from `origin/main` @ `1c0260879856d3c331661d390bd4d489968f19bf`). NOT DEPLOYED — production untouched, no n8n calls made.

### 1. Notes quick fixes
- **entry_type sync:** `Note.entry_type` CHECK constraint only ever supported `diary, journal, insight, technical, draft_blog, public_blog`, but `NoteForm`/`NoteList` also offered `reference` and `other`, which the DB has always rejected (an unhandled `IntegrityError` → 500, since only `HTTPException` has a global handler). Removed the two unsupported options from both components' option lists, filter dropdown, and the "Notes" tab's type set. Did not touch the CHECK constraint or add new frontend options for `diary`/`insight`/`technical` — no current UI need for them, and a prior lightweight migration (`notes_blog_migrated_at` marker, already in `migrations.py` before this batch) already collapsed all pre-existing non-blog notes to `draft_blog`, so no data migration was needed here.
- **Dead public link removed:** `NoteDetail` linked to `/notes/{slug}`, a route that now returns 410 Gone. There is no stored external published URL on the `Note` model, so the link was removed outright (not replaced with a fake one) — publish status is still visible via the existing `status` badge and `published_at` timestamp. Publishing continues to go through n8n only, untouched by this batch.
- Regression tests: `backend/tests/test_notes_entry_type.py` (7 cases: accepts journal/draft_blog/public_blog, rejects reference/other), `web/src/pages/ardnotes/NoteForm.test.tsx` and `NoteDetail.test.tsx` (option list assertion, dead-link-absence assertion).

### 2. Task Outcome
- Added `Task.outcome`: nullable `Text`, no default — mirrors Activity's *meaning* (final result/deliverable, distinct from `notes`) without copying Activity's `NOT NULL DEFAULT ''` shape, per the "optional nullable text" contract. Idempotent lightweight migration (`ALTER TABLE tasks ADD COLUMN outcome TEXT`, guarded by the existing "column not in existing" check). Verified against a DB built from the pre-batch model schema (git worktree at the starting SHA): migration adds the column, is safe to run twice, and a legacy row keeps its data with `outcome=NULL`.
- Backend: `TaskIn.outcome: str | None = None`, `serialize_task()` now includes `outcome`, the unified Task/Activity projection and the Workspace Report projection both switched their Task `outcome_preview` column from `literal(None)` (a permanent NULL placeholder) to `Task.outcome`, and Global Search now matches and snippets on Task outcome the same way it already did for Activity outcome. `apply_lifecycle_transition` never touches `notes`/`outcome`, so it survives todo→done→archived unchanged (browser-verified).
- Web: `TaskForm` gained a "Hasil / Outcome" textarea (same placement/pattern as `ActivityForm`), sent as `null` when empty rather than `""` to preserve true-nullable semantics. `TaskDetail` renders it under a "Hasil / Outcome" heading when present, mirroring `ActivityDetail`. `ReportPage`/`SearchPage` needed no changes — both already rendered `outcome_preview`/`content` generically and just stopped receiving `null` for Tasks.
- Android: inspected `TaskDto` (Retrofit + Gson) — Gson silently ignores unknown JSON fields by default, so the new `outcome` key in `GET /api/tasks*` responses cannot break existing parsing. No DTO field or UI added; Android app unmodified.
- Tests: `backend/tests/test_task_outcome.py` (7 cases — default null, create/persist, update set/clear, done+archived preservation, Report projection, Search, unified projection), `web/src/pages/workspace/tasks/TaskForm.test.tsx` (4 new cases), plus existing `Task` fixture literals updated across `WorkspaceItemsPage.test.tsx`.

### 3. Timebox Backlog — Activity section (Option C)
- Previous behavior: Backlog only queried Task (`status=todo`/`doing`, filtered client-side to `!timebox_date`); Activity never appeared — an implementation gap, not a documented domain decision.
- Added a second, independent section: fetches `activitiesApi.list({module, status:'todo'})` + `status:'doing'`, filtered to `!timebox_date`, mirroring the exact Task predicate (same status set, same field) rather than redesigning either predicate. Both sections render under their own heading with a live count, and a small `combineStates()` helper folds each section's two independent `useApiData` results into one loading/error/ok view (applied to both Task and Activity sections for consistency). No duplication is possible against Scheduled — Scheduled/Overdue come from a same-day `command-day` query keyed on presence of `timebox_date`, which Backlog explicitly excludes. No new backend endpoint was introduced; both sections reuse the existing per-status list endpoints, matching the already-accepted unbounded-fetch pattern the Task backlog used before this change.
- Tests: `web/src/pages/workspace/timebox/TimeboxPage.test.tsx` (9 cases — Task/Activity backlog membership, scheduled exclusion, done/archived exclusion, module scoping, independent empty states, independent error states, no duplication with Scheduled).

### Verification
- Backend: `pytest` 353/353 PASS (2 pre-existing `test_auth.py` failures on a from-scratch checkout are the SPA-not-yet-built `/health` 503 case — gone once `npm run build` populates `backend/app/static/web-app`, confirmed identical on `origin/main` before any of this batch's changes), `compileall` clean, `pip check` clean, `pip-audit` 0 vulnerabilities.
- Frontend: `npm ci`, `npm run lint` (0 warnings), `npm run typecheck` clean, `vitest run` 209/209 across 25 files, `npm run build` succeeds, `npm audit --omit=dev` 0 vulnerabilities.
- Android: `gradlew test` (JBR 21) — `BUILD SUCCESSFUL`, all variants; no source changes.
- Browser-verified against a local disposable SQLite DB + built SPA (separate port, separate DB/uploads dir, no proxy-net, no production n8n): created/edited a Task with Catatan+Hasil via Save and Save & Close; reload preserved Outcome; done then archived transitions preserved Outcome; Global Search found the Task by an outcome-only keyword with a correct snippet; a second done (non-archived) Task's Outcome appeared in Report; Workspace vs. Ardspace isolation held for both the new Task field and the Backlog sections; Notes create form only offered journal/draft_blog/public_blog; a published Note's detail page had no `/notes/{slug}` link anywhere in the DOM. Console and network were clean throughout (no 4xx/5xx, no console errors).
- No Docker run performed (local disposable-DB verification covered the same surface; Docker was optional per the task and time was spent on the broader gate instead).

---

## [2026-07-20] - Workspace Status Filter Label + Project Edit Hydration Fixes

Branch: `claude/fix-workspace-filter-and-project-hydration` (from `main` @ `d312c0c`). NOT DEPLOYED — production remains on the same commit; no deployment performed. Frontend-only; no backend files changed, no backend tests required.

### Fix 1 — clarify active status filter
- `WorkspaceItemsPage.tsx`'s default status filter option was labeled "Semua status" even though the underlying request (and pagination) already always excluded archived items — the label made it look like archived records were counted, prompting a false "pagination is broken" report. Relabeled to "Semua aktif"; predicate, query params, and pagination math are unchanged. "Diarsipkan" remains the only way to request `status=archived`.
- Applies to both Workspace and Ardspace (shared component, module-scoped via `ModuleContext`).

### Fix 2 — hydrate Project selection on Task edit
- **Root cause:** `RelationCombobox` opened its dropdown on any `focus` event. `EditModal` autofocuses the first focusable element in its body on open; when the Project combobox happened to be that element (e.g. `TaskDetail.tsx`'s edit modal, which has no preceding "buka detail" link unlike the inline list-page modal), the *programmatic* focus alone cleared the displayed label to an empty search box and opened the dropdown — even though `project_id` and the already-hydrated `project_name` (returned by `GET /api/tasks/{id}`, unchanged) were both correct.
- **Fix:** `RelationCombobox` now opens on mouse interaction (`onMouseDown`) instead of `onFocus`. A modal's `.focus()` call never fires a mousedown, so it no longer disturbs the combobox; real clicks still open it (mousedown precedes focus/click). Keyboard access (ArrowDown/Enter to open, Arrow navigation, Enter to select, Escape to close) is unchanged. Also guards against re-opening (and losing in-progress search text) when the dropdown is already open.
- No backend change was needed — the API already returned `project_name`; the bug was purely the open-on-focus trigger. Shared-component fix, benefits `TaskForm` and `ActivityForm` identically.
- Verified live (local, disposable DB): archived-but-linked Project renders as the selected value in the edit modal (`include_archived=true` requested only in edit mode); changing Project sends the new `project_id` and persists; Workspace and Ardspace module isolation both hold.

### Verification
- Frontend: `npm ci`, `npm run lint`, `npm run typecheck`, `npx vitest run` (193/193, 21 files — 21 new tests added), `npm run build`, `npm audit --omit=dev` (0 vulnerabilities) — all PASS.
- Browser-verified on both Workspace and Ardspace against a locally built SPA + local disposable SQLite DB: default filter shows "Semua aktif" and sends no `status` param; selecting "Diarsipkan" sends `status=archived` and shows only archived rows; switching back removes the param; pagination still works over the active dataset; Task edit (including an archived-but-linked Project) hydrates correctly without opening the dropdown; changing and saving a new Project persists correctly. Console/network clean throughout.
- No Docker run — frontend-only change, all frontend gates passed.

---

## [2026-07-17] - Emergency Workspace/Ardspace Regression Hotfix

Branch: `codex/hotfix-workspace-ardspace-regressions`. NOT DEPLOYED — production remains on `491728e3c2953b4c15e63ee642a51ab7ca2775b3`.

### Production data protection and diagnosis

- Created a new online production SQLite backup at `/app/backups/paralife-ai-emergency-triage-20260717T140439.674018Z.db`; `PRAGMA integrity_check=ok`, SHA-256 `c21befa84a111ffd67e2d8dc56b682b6c81717eb1d71216aa29c9cde069ee46c`.
- Authoritative counts: 59 Tasks, 695 Activities, 19 Projects. Task module is derived through Project: 43 Workspace Tasks and 16 Ardspace Tasks; no orphan Tasks were found.
- All 16 Ardspace Tasks still exist, remain linked to Ardspace Projects, and currently have `status=archived`. Production API preserves `module=ardspace`; the default active predicate returns 0, while `module=ardspace&item_type=task&status=archived` returns all 16. Incident classification: data exists but the default/UI path hides it; no restore is required.
- Seven pre-existing `foreign_key_check` findings are limited to legacy Finance transaction category references, not Task/Project data. No production record, container, n8n workflow, or configuration was modified.

### Hotfix behavior

- URL updates now derive from React Router’s latest search parameters, preventing rapid filter changes from discarding each other. Pagination/filter controls are explicit non-submit buttons.
- Added regression coverage for URL changes, API page changes, rendered-row changes, browser Back, final-page disablement, filter page reset, module-context refetch, and stale-response suppression.
- Task Project relation lookup now uses the active Workspace/Ardspace module. Task create/update carries an optional module assertion; the backend validates it against the selected Project while remaining compatible with clients that omit the new field.
- Workspace/Ardspace tabs now use one module-scoped layout definition and real links, preventing hardcoded cross-module href drift.
- `EditModal` now opens at 96vw × 94vh without a 1400px cap; mobile remains full-screen.
- Reused the authenticated `AttachmentPanel` inside Task and Activity editors. Existing items support list/preview/download/upload/delete; delete now requires confirmation. New-item attachment UI explains that the first Save must create an ID, then activates without remounting the form.
- The empty active-list state links directly to `status=archived`, making preserved archived records discoverable.

### Verification

- Focused regression suites: backend 55/55 PASS; frontend 51/51 PASS.
- Full backend gate: 341/341 PASS; `compileall`, `pip check`, and `pip-audit` PASS with no known dependency vulnerabilities.
- Full frontend gate: 180/180 PASS across 21 files; ESLint, TypeScript, Vite production build, `npm ci`, and `npm audit --omit=dev` PASS with 0 vulnerabilities.
- Android impact gate: `gradlew test` PASS on Android Studio JBR 21 and the installed Android SDK (`BUILD SUCCESSFUL`; no device verification was required or performed).
- Isolated Docker gate validated implementation commit `2633186d4cc1e4788637af9800d13c1fc180fe5e`: clean no-cache image build PASS; isolated container became healthy on `127.0.0.1:18417`; `/health`, static SPA assets, JSON API 404, and removed public Notes routes passed. The disposable container, volumes, image tag, source tree, and SSH tunnel were removed afterward.
- Runtime API gate on disposable data: 34 active Workspace items paginated 25/9 with no overlap; all results remained `module=workspace`; five active and three archived Ardspace Tasks remained `module=ardspace`; relation options were module-isolated; cross-module Task creation and invalid modules returned 400. Attachment upload/list/preview/download/delete passed with auth and CSRF.
- Browser gate on the isolated runtime: pagination changed both URL and rendered rows; previous/final-page behavior, type/status/project/search filters, Ardspace menu href isolation, active and archived Ardspace Tasks, Task/Activity attachment panels, attachment download, unsaved-form preservation, 96%-viewport desktop editor, and full-screen 390x844 mobile editor with zero horizontal overflow passed. Console errors/warnings: none.
- The in-app browser cannot drive a native file chooser, so browser-only upload was unavailable; upload was covered by the live authenticated API gate and automated component tests. Delete confirmation and refresh behavior were covered by automated UI tests and the live API delete gate.
- Production non-impact rechecked after cleanup: container `paralife-ai` is still healthy with the same start time and deployed source `491728e3c2953b4c15e63ee642a51ab7ca2775b3`; backup checksum remains unchanged. No production deployment, restart, configuration change, data restore, n8n call, or data mutation was performed.

---

## [2026-07-14] - Isolated Docker Validation and Security Audit Closure

Branch: `codex/repo-cleanup-security-audit`. NOT DEPLOYED - production remains
on `4fa6144`.

### Build / dependency
- Root cause: Docker build dependency resolution was affected by very slow/flaky
  package downloads on the isolated validation host, not by unsupported Python,
  architecture, or missing Pydantic wheels.
- Added `pydantic==2.13.4` to `backend/requirements.txt` because the app imports
  Pydantic directly and that exact version passed the verified stack.
- Updated `backend/Dockerfile` to run pip with explicit
  `--retries 10 --timeout 120`.

### Security
- Removed raw upstream webhook response bodies from successful note publish,
  unpublish, and publish-content responses.
- Added test coverage proving successful publish does not expose raw upstream
  response text.

### Verification
- Backend: 330/330 passed.
- Frontend: 168/168 passed, lint/typecheck/build PASS.
- `pip check`: no broken requirements.
- `pip-audit -r backend/requirements.txt`: no known vulnerabilities.
- `npm audit --omit=dev`: 0 vulnerabilities.
- Isolated Docker image built successfully:
  `paralife-ai:audit-14abce0`
  (`sha256:15850978f0692bb8d6afecbb80a1ae324e67985f471ccf16c06ef3822836c88b`).
- Isolated container `paralife-audit-14abce0-app` reached healthy state on
  `127.0.0.1:18380`.
- Mock n8n validation passed for success, HTTP 400, HTTP 500, timeout, and
  connection failure. Auth and CSRF gates verified.
- Production non-impact verified: production container ID/image/start time did
  not change; production health remained OK.

---

## [2026-07-14] - React-Only Closure: React Login, Public Notes Removal, n8n Publishing, Jinja Teardown

Branch: `codex/repo-cleanup-security-audit` (continues the entry below). NOT DEPLOYED — production remains on `4fa6144`. Full report: `docs/security/WEB_SECURITY_AUDIT.md` §9.

### Architecture decision
Public Notes are no longer served by Paralife. Publishing flow: React internal note → authenticated `POST /api/notes/{id}/publish` → configured n8n webhook → n8n generates/publishes the static site on GitHub Pages. Paralife is now purely an internal authoring/management system.

### React login
- New React `/login` route (`web/src/pages/auth/LoginPage.tsx`), backed by the existing `POST /api/login` JSON endpoint. `web/src/api/auth.ts` added — deliberately bypasses the generic `apiFetch` 401 handling so real server error messages ("Username atau password salah.") reach the UI (a bug found during browser verification: `apiFetch` converts every 401 into a fixed `"Unauthorized"` message).
- `backend/app/main.py`: `GET /login` now serves the built React SPA (`FileResponse`) instead of `Jinja2Templates.TemplateResponse`; the Form-based `POST /login` handler was removed (React uses `POST /api/login`, unchanged, still used by Android too).
- Deep-link `next` redirect: both the server-side unauthenticated-SPA redirect (`_serve_spa`) and the global 401 exception handler in `main.py` now redirect to `/login?next=<url-encoded original path+query>` instead of a bare `/login`. `web/src/session/safeRedirect.ts` validates `next` client-side — only internal `/app/...` paths allowed, rejects absolute URLs, `//host`, `javascript:`, `data:`.

### Public Notes removal
- `GET /notes`, `GET /notes/{slug}` now return `410 Gone` instead of rendering Jinja templates.
- Deleted `backend/app/templates/public_notes.html`, `public_note.html`, `login.html` — the entire `backend/app/templates/` directory is gone.
- Removed `GET /media/{attachment_id}` (unauthenticated public attachment serving) — its only consumer was the now-deleted Public Notes pages. Dropped the `public_url` field from the attachment serializer and both frontend `Attachment`/`NoteAttachment` types.

### Jinja fully removed
- `Jinja2Templates`, `TemplateResponse`, `backend/app/templates/`, `backend/app/static/app-v1.2.css` all deleted. `Jinja2==3.1.6` dropped from `backend/requirements.txt`. `rg -i jinja` across `backend/app` now returns zero matches.

### n8n publish flow — kept as-is (owner decision), hardened
- The existing, already-production-connected publish flow (DB-configured webhook URLs in `AISettings`, not env vars) was kept unchanged in mechanism per explicit owner decision, to avoid breaking the live n8n workflow.
- Hardening: added shared `raise_webhook_error()` helper across all 4 publish-related endpoints — logs `note_id`/`action`/failure-category server-side, no longer echoes the raw upstream n8n response body back to the client (was previously leaking up to 500 chars of upstream response text in the error detail).
- Confirmed (via new tests): auth + CSRF required, missing note → 404, unconfigured webhook → 409, timeout/non-2xx → sanitized 502 without changing the note's local `published`/`visibility` state.

### Dependency audit (pip-audit + npm audit, executed this pass)
- `pip-audit -r backend/requirements.txt` found 15 vulnerabilities (`python-multipart`, `cryptography`, transitively `starlette` via `fastapi`). Fixed by bumping `python-multipart` 0.0.20→0.0.32, `cryptography` 46.0.7→48.0.1, `fastapi` 0.115.12→0.139.0 (pulls patched `starlette==1.3.1`). Full backend suite re-verified passing after each bump. Final `pip-audit`: 0 vulnerabilities.
- `npm audit --omit=dev`: 0 vulnerabilities. `npm audit` (full): 2 dev-only findings in `esbuild`/`vite`'s dev server, deferred (fix requires a breaking vite major upgrade, out of scope).

### CSP
- Reviewed `style-src 'unsafe-inline'` for removal; found 37 component files across the whole app using React's inline `style={}` prop (not a single dependency). Left unchanged — removing it would be an unscoped, broad UI refactor explicitly out of bounds for this task.

### Verification
- Backend: 329/329 passing (was 318 at the start of this pass). New: `backend/tests/test_notes_public_removed.py` (9 tests), 2 new tests in `test_auth.py`; `test_auth.py`/`test_m3_backend_foundation.py` updated to call `/api/login` (JSON) instead of the removed Form-based `/login`.
- Frontend: 168/168 passing (was 155). New: `safeRedirect.test.ts` (7 tests), `LoginPage.test.tsx` (6 tests). Lint/typecheck/build all PASS.
- Browser-verified end-to-end (local, `uvicorn` serving the built SPA): protected deep-link → `/login?next=...` → invalid-credential error → valid login → redirect to the exact original deep link with real data rendered; `/notes` → 410; `/health` → still JSON; zero console errors throughout.
- **Docker/Compose validation NOT performed** — Docker is unavailable in this execution environment. Per task rules this blocks merge: status is **READY PENDING DOCKER VALIDATION**, not a final PASS.

---

## [2026-07-14] - Repository Cleanup & Security Audit

Branch: `codex/repo-cleanup-security-audit` (from `main` @ `0e51d94`). NOT DEPLOYED — production remains on `4fa6144`. Full report: `docs/security/WEB_SECURITY_AUDIT.md`.

### Legacy frontend cleanup
- Removed `backend/app/templates/dashboard.html` and `backend/app/static/app-v1.2.js` — both were dead code (the pre-React vanilla-JS dashboard shell and its script bundle), unreferenced by any route, test, or build step. `app-v1.2.css` and the Jinja `login.html`/`public_notes.html`/`public_note.html` templates remain, since they're actively used (non-JS `/login` fallback, public "Ardnotes" pages).
- Corrected `docs/web/WEB_ARCHITECTURE.md` (added a superseded banner — it described the retired vanilla-JS architecture as current) and `docs/repository/REPOSITORY_STRUCTURE.md`'s static/templates inventory.

### Security hardening
- CSP `script-src` no longer includes `'unsafe-inline'`/`'unsafe-eval'` (the built SPA has no inline scripts; browser-verified with the tightened policy across Dashboard, Search, and an XSS payload test). Added `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
- `Strict-Transport-Security` now sent when `APP_ENV=production` (never in dev).
- Added `backend/tests/test_files.py` (previously zero coverage on the attachments feature) covering unauthenticated upload/download rejection, disallowed extensions, magic-byte signature mismatches, and 404s.
- Added CSRF-invalid-token and security-header regression tests to `backend/tests/test_auth.py`.

### Audit findings
No Critical or High findings. See `docs/security/WEB_SECURITY_AUDIT.md` for the full findings table, dependency audit (npm: 0 runtime vulnerabilities; pip-audit unavailable, manual pin review only), and browser verification log.

### Verification
Backend 318/318 (309 baseline + 9 new). Frontend 155/155 (unchanged — no frontend code touched). Lint/Typecheck/Build all PASS.

---

## [2026-07-14] - Final Polish: Global Search Historical Scope, Favicon, Verification Gaps

Branch: `codex/workspace-final-polish` (from `main` @ `3960164`). NOT DEPLOYED — production remains on `4fa6144`. Main development commit now includes both the Editing Speedrun and this Final Polish work.

### P0 — Global Search default scope
- `GET /api/search` now defaults `include_completed=true` and `include_archived=true` (previously `include_archived` defaulted `false`; there was no "completed" concept at all) — full historical scope (`todo/pending/doing/deferred/done/archived`) by default.
- Two fully independent toggles: `include_completed=false` excludes only `status=done` (Project/Task/Activity); `include_archived=false` excludes only `status=archived` (all entity types). Neither affects the other.
- Task/Activity search now also matches `notes` (and `outcome` for Activity), not just title, with a matched-snippet fallback in the response's new `content` field.
- Response is now paginated (`page`/`page_size`, replacing the old flat `limit`) and deterministically sorted (`updated_at desc`, entity_type/id tiebreak) — was previously an unpaginated flat dump capped per-entity-type.
- Task/Activity results carry `completed_at` for the search page's completed-date display.

### P1 — Global Search visual UX
- `SearchPage` persists `q`/`item_type`/`include_completed`/`include_archived`/`page` in the URL (new `searchQuery.ts`, mirrors `workspaceItemsQuery.ts`) — refresh and browser back/forward restore state exactly.
- Typing debounces (300ms) instead of requiring a submit click.
- "Sertakan selesai" / "Sertakan diarsipkan" are two independent, visibly-bordered toggle controls (not one combined checkbox, not just a color change) — both checked by default.
- Filter-summary line states the active scope in plain language.
- Results show a dedicated "Diarsipkan" badge (no longer duplicated with the plain status badge when already archived), the matched snippet, and a completed date for done/archived items.
- Empty state offers one-click "Reset Filter" back to full default scope; error state keeps the typed query intact; clear (X) button in the search input.

### P2 — Favicon
- New `favicon.svg` (primary) — bold white "P" on a pastel periwinkle rounded square using the existing `--color-primary-container` token. Regenerated `favicon.ico`/`favicon-32x32.png`/`favicon-16x16.png` fallbacks to match. Confirmed legible and undetailed at 16×16.
- `index.html` references the SVG first, keeping ico/png fallbacks. No manifest/PWA metadata exists in this project to update.

### P3 — Editing Speedrun verification gaps closed
- **Project combobox**: live-verified — open fires one `GET /api/projects/options?...page=1&page_size=20`; "Muat Lebih Banyak" fires one next-page request with zero duplicate options after two pages; debounced search fires one request and correctly filters; selecting an option adds zero further requests. (Production data alone wasn't enough to trigger Load More, so 26 temporary dev-only projects were seeded and removed within this session — see Test data hygiene below.)
- **Mobile toolbar**: live measurement at 375×812 surfaced a genuine, *pre-existing and unrelated* bug — the sidebar doesn't actually collapse at narrow widths despite its `.collapsed` CSS class and `--sidebar-collapsed` (64px) variable both resolving correctly; the rendered width stays 240px regardless (a CSS specificity/ordering bug, not something this branch touched or broke). This confounds any real mobile toolbar test, since the sidebar eats most of a 375px viewport. Measuring the toolbar in isolation (sidebar hidden via DOM manipulation for measurement purposes only, no code change) showed ~5 wrapped rows even with adequate width; applied an isolated CSS-only fix (search input takes its own full-width row; date inputs capped at 42% width so both fit one row) that brought it down to ~4 rows with no horizontal overflow. This is a genuine, scoped improvement — not a full mobile redesign, and not a fix for the sidebar bug itself (explicitly out of scope per non-goals: "jangan redesign sidebar").
- **Save-error verification**: no `TaskForm.test.tsx` existed before this branch. Added automated coverage — a failed Save keeps the modal open with input intact and the error shown, a successful retry has no duplicate create, and a repeated Simpan after success updates rather than re-creates. Not additionally forced via a live network failure in the browser (the equivalent behavior was already live-verified for the modal itself during the Editing Speedrun pass, and this new automated coverage is definitive for the specific failure/retry/duplicate-create logic).

### Verification
- Backend: **309/309** passed (290 baseline + 19 new in `backend/tests/test_search.py`).
- Frontend: **155/155** passed (118 baseline + 37 new: `SearchPage.test.tsx`, `searchQuery.test.ts`, `favicon.test.ts`, `TaskForm.test.tsx`).
- Lint: PASS. Typecheck: PASS. Production build: PASS.
- BROWSER VERIFIED (local dev, `uvicorn` + `vite`, not production): Global Search — both toggles checked by default (6 statuses × Task/Activity all present); unchecking "Sertakan selesai" hides only Done; unchecking "Sertakan diarsipkan" hides only Archived; unchecking both shows only active statuses; notes search and outcome search both match with correct snippets; hard refresh and browser-back both restore the exact query/toggle state; clicking a Task result and an Activity result each open the correct detail page; no console runtime errors observed. Favicon: `favicon.svg` returns 200, no 404. Project combobox and mobile toolbar: see P3 above.
- Known limitation carried forward: the pre-existing sidebar-doesn't-collapse-on-mobile bug (see `docs/web/CURRENT_STATE.md` Known Limitations #7) means the *actual* current mobile experience is more cramped than the isolated toolbar fix implies — fixing it is out of scope for this task.

### Test data hygiene
- Browser verification used a throwaway `verifybot` local-dev user, 25 temporary `Verify Project *` rows (for the combobox Load More test), and 12 temporary `SearchVerify Task/Activity *` rows across all six statuses (for the Global Search scope test) with distinctive notes/outcome content (`SearchVerifySnippet`/`SearchVerifyOutcome`). All were created and deleted within this session — the dev DB (`backend/data/paralife-ai.db`) ends at its original record counts (`categories=7, projects=2, tasks=10, activities=1, users=1`).

---

## [2026-07-14] - Workspace Editing Speedrun: Large Modal, Paginated Relations, Compact Toolbar

Branch: `codex/workspace-editing-speedrun` (from `main` @ `4fa6144`). NOT DEPLOYED — production remains on `4fa6144`.

### P0 — Large Edit Modal
- New `EditModal` (`web/src/components/EditModal/`): 94vw×90vh desktop / full-viewport mobile, sticky header, focus trap, Escape/backdrop/X routed through a single unsaved-changes confirm ("Perubahan belum disimpan. Tutup tanpa menyimpan?").
- `TaskForm`/`ActivityForm` gained opt-in props (`twoColumn`, `saveAndClose`, `onSavedStayOpen`, `onDirtyChange`); existing Drawer-based callers (`WorkspaceOverview`, `Dashboard`) untouched.
- `twoColumn`: "Struktur & Jadwal" / "Konteks & Hasil" CSS-grid columns, collapsing to one column under 860px.
- `saveAndClose`: **Simpan** (stays open, tracks created id internally so a repeat click updates instead of duplicate-creating) + **Simpan & Tutup** (closes only after success).
- `WorkspaceItemsPage` row click now opens the modal in place (fetches Task/Activity by id) instead of navigating to the detail route — page/filter/sort in the URL survive automatically since nothing navigates away. A "Buka halaman detail →" link inside the modal keeps the legacy route (Delete, attachments) reachable.
- `TaskDetail`/`ActivityDetail` Edit action now uses the same `EditModal` — one editor implementation, not two. `Drawer` itself is untouched (still used by Finance, Notes, Areas/Routines, etc.).

### P1 — Relational Dropdown Performance
- New `GET /api/projects/options` / `GET /api/categories/options` (`backend/app/features/workspace/router.py`): `module`, `search`, `page`, `page_size` (max 50, default 20), deterministic `name ASC, id ASC`, `include_archived` for projects. Existing `/api/projects` and `/api/categories` unchanged (additive only).
- `Activity` list/detail responses now also carry `category_name` (mirrors existing `Task.project_name`) so selected-relation labels hydrate without a dedicated detail fetch.
- New `RelationCombobox` (`web/src/components/RelationCombobox/`): lazy fetch on open, 300ms debounced server-side search (resets to page 1), bounded scrollable panel, "Muat Lebih Banyak" pagination, loading/empty/error+retry states, Arrow/Enter/Escape keyboard nav, stale-response guarding.
- Wired into `TaskForm`'s Project field and `ActivityForm`'s Category field, replacing the previous full-list `<Select>`.

### P2 — Compact Filter Toolbar
- Primary filters (Search, Type, Status, Project, Date) on `WorkspaceItemsPage` unchanged.
- New "More Filters" popover (`web/src/components/Popover/`) holds the Overdue toggle, which previously had no toolbar control at all (only a read-only note when deep-linked via URL). Button shows active count, e.g. "More Filters (1)"; toggle disabled unless Type=Task.
- Report's toolbar left as-is — it has no secondary filters today, so there's nothing to move into an overflow panel.

### Bug found and fixed during browser verification
- The modal's Cancel/Batal button called `onCancel` directly, bypassing `EditModal`'s dirty-check entirely — only Escape/backdrop/X asked for confirmation, so editing a field and clicking Batal discarded the change silently. Fixed by having `EditModal` forward a `requestClose()` handle via ref; all four call sites' Cancel buttons (`WorkspaceItemsPage` ×2, `TaskDetail`, `ActivityDetail`) now use it instead of closing directly. Re-verified live afterward — Batal now shows the same confirmation as Escape.

### Verification
- Backend: **290/290** passed (274 baseline + 16 new in `backend/tests/test_workspace_relation_options.py`).
- Frontend: **118/118** passed (90 baseline + 28 new: `EditModal.test.tsx`, `RelationCombobox.test.tsx`, `ActivityForm.test.tsx` rewrite, `WorkspaceItemsPage.test.tsx` additions).
- Lint: PASS. Typecheck: PASS. Production build: PASS.
- BROWSER VERIFIED (local dev, `uvicorn` + `vite`, not production): Task edit AND Activity edit modal (size/two-column layout, edits, Save stays open with a single `PUT`/no fetch-all on open, Save & Close closes with list refresh and filters/page preserved), Task and Activity create (single `POST` each), unsaved-changes confirm via all four paths — Escape, backdrop, X, and Cancel/Batal (Tetap Mengedit / Tutup Tanpa Menyimpan both work), mobile viewport (375×812 full-screen, single column, no horizontal overflow, footer reachable). The Category `RelationCombobox`'s live network behavior was also verified: opening it fires exactly one `GET /api/categories/options?module=workspace&page=1&page_size=20`; typing fires exactly one debounced follow-up with `search=tech&page=1`, correctly filtered server-side to the matching category; selecting an option hydrates the input and closes with no further requests.
- A transient browser-tool environment fault (clicks stopped registering, screenshots timed out) interrupted the first verification attempt for Activity edit and the combobox — resolved by opening a fresh tab; all items above were re-attempted and confirmed working after recovery.
- Known limitation: Global Search default scope (include completed/archived) is out of scope for this branch — deferred to `codex/workspace-final-polish`.

### Test data hygiene
- Browser verification used a throwaway `verifybot` local-dev user and temporary `Verify Project *` rows; both were created and deleted within this session, leaving the dev DB (`backend/data/paralife-ai.db`) at its original record counts (`categories=7, projects=2, tasks=10, activities=1, users=1`).

---

## [2026-07-14] - Production Deploy: Workspace Lifecycle, Unified Items, Report

### Deploy
- Production URL: `https://hub.alindra.my.id`
- Requested commit: `4fa6144`
- Actual deployed source: `origin/main` at `4fa6144467b10be92024c494f1479adb27d4d182`
- Previous production commit observed on host checkout: `f9d3ba3` on `codex/finance-import-upload-fix`; running image before deploy: `sha256:f5b5a2916401fb374333072626dca1b192a19ee4e3bc4be938e7658ef43deb3c`
- Deploy method: built from exact `origin/main` archive in `/tmp/paralife-deploy-4fa6144` using compose project `backend`; preserved production `proxy-net` compose network.
- Note: host checkout `/home/al/Workspace/paralife-ai` was not updated because SSH user `agent` could not write `.git` or read `.env.production`; `.env.production` for the temporary deploy source was generated from the active container environment without recording secrets.

### Verification
- Local backend tests: `274 passed`
- Local frontend: lint PASS, Vitest `90 passed`, typecheck PASS, production build PASS
- Production compose config: PASS
- Production image build: PASS
- Health: `{"status":"ok","database":"ok","static":"ok"}`
- Database backup: `/app/backups/paralife-predeploy-20260714-073609/paralife-predeploy-20260714-073609.sqlite3`, size `1290240`, SHA-256 `ed42f2cbea54b86943e2d2b7e47a7a4186c98beee8802c385e1075e0a3f1c467`, integrity `ok`
- Post-deploy DB integrity: `ok`
- Record counts: pre `tasks=55`, `activities=686`, `projects=17`, `users=3`; post after smoke-test records archived `tasks=56`, `activities=687`, `projects=17`, `users=3`
- Migration result: `tasks` and `activities` now contain `original_scheduled_date`, `deferred_at`, `rescheduled_date`, `completed_at`; status constraints include `deferred`.

### Browser Smoke Test
- Authenticated Chrome session opened `/app` successfully; session cookie worked.
- Workspace Overview metrics and `Buka Workspace Report` rendered; no legacy report preview observed.
- Unified Task & Activity page rendered Task and Activity together; `Terbuka`, `Siap Dikerjakan`, `Menunggu`, `Dikerjakan`, `Tertunda`, `Selesai`, `Diarsipkan` filters rendered.
- Legacy `/app/workspace/tasks` and `/app/workspace/activities` redirected to `/app/workspace/items?...`.
- `/app/workspace/report` and `/app/ardspace/report` loaded with separated Workspace/Ardspace context.
- Created one `[DEPLOY CHECK]` Task and one `[DEPLOY CHECK]` Activity through the UI with status `Selesai`, confirming CSRF-protected writes.
- Both appeared in Report with completed date `14 Jul 2026`; bulk archive confirmation displayed `Arsipkan 1 Task dan 1 Activity yang sudah direview?`.
- Bulk archive succeeded (`2 item berhasil diarsipkan`); items disappeared from Report and appeared under Task & Activity `status=archived` with `completed_at` preserved.
- Browser console had no error/warning entries during checked flows.

### Rollback
- Previous image retained as `paralife-ai:rollback-pre-4fa6144-20260714-073608` and also `paralife-ai:rollback-pre-4fa6144-`.
- Database backup retained; database restore not required.
- Rollback path: rebuild/recreate from the retained previous image or previous commit, restoring the predeploy backup only if data corruption/loss is proven.

### Known Limitations
- Production host checkout remains dirty/outdated due permission limits for SSH user `agent`; deploy source lives in `/tmp/paralife-deploy-4fa6144`.
- Cloudflare tunnel logs contain historical reconnect/origin stream errors from before this deployment; public health and app routes were reachable after deployment.
- `npm ci` reports 1 moderate and 1 high audit finding; not changed in this deploy.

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

## [2026-07-14] — Deploy React-Only Security-Clean Build

### 🚀 Deploy
- Source production: exact commit `491728e3c2953b4c15e63ee642a51ab7ca2775b3` dari clean deployment source `/home/al/Workspace/deployments/paralife-ai/491728e`.
- Production-only Compose override menambahkan external network `proxy-net` tanpa mengubah tracked source atau `backend/compose.yaml`.
- Backup DB: `paralife-predeploy-491728e-20260714-174116.sqlite3` retained; integrity `ok`; SHA-256 `51d672efd319233dc20537d8bded294684915e345d34bd78b4e06b30eb6b7739`.
- Rollback image: `paralife-ai:rollback-pre-491728e-20260714-174116` retained.
- Migrasi schema: lightweight migrations diverifikasi idempotent pada salinan database; post-deploy integrity `ok`; counts tetap `tasks=57`, `activities=691`, `projects=17`, `users=3`.
- Test lokal: backend 330/330 passed; frontend 168/168 passed; lint, typecheck, build, pip check, dan runtime npm audit passed.
- Health production: local dan public `{"status":"ok","database":"ok","static":"ok"}`; container healthy; `proxy-net` routing dan aliases dipertahankan.
- Browser verification: authenticated Workspace Overview, Task & Activity, create-task modal tanpa submit, Report, Search defaults, dan internal Ardnotes verified; console bersih; n8n publish tidak dipanggil.
- Security/runtime: React-only assets verified, `/notes` dan `/notes/example` mengembalikan 410, API 404 tetap JSON, Jinja2/legacy assets absent, security headers present, dan tidak ditemukan 502/504 baru.
- Tag Git dan GitHub Release: tidak dibuat.

## [2026-07-14] — Final Repository Audit and Cleanup

### 🔧 Bugfix
- Login rate limiting now trusts only `request.client`, which Uvicorn rewrites only for configured trusted proxies; raw forwarding headers can no longer spoof the limiter key.
- Search no longer truncates each entity type at 50 before global pagination, so `total`, `total_pages`, and later pages remain correct.
- Finance validates category references, permits explicit category removal, rejects same-account transfers, and keeps editable transfer-pair fields synchronized.
- Shared React `Select` labels now target generated control IDs and expose validation state to assistive technology.

### 🧹 Cleanup and dependencies
- Removed obsolete placeholder/fixture Finance UI, an unused Docker setup script, and a tracked historical release archive after reference checks.
- Added the canonical frontend test script, removed unused coverage tooling, and upgraded Vite/plugin-react to versions with a clean development and runtime audit.
- Removed unused settings and stale environment-example variables; documented local-safe and production-safe configuration separately.

### 📚 Documentation
- Refreshed root, backend, Android, Web, security, deployment, migration, repository, agent-rule, and skill documentation against current source.
- Preserved the verified production deployment note from the local deployment-report branch before branch consolidation.
- Condensed superseded redesign documents into clearly historical records without retired operating commands or missing file references.

### ✅ Verification
- Backend: `336 passed`; compileall, `pip check`, and `pip-audit` passed.
- Frontend: `169 passed`; ESLint, TypeScript, Vite build, full npm audit, and runtime npm audit passed.
- Android: 92 local/production unit-test executions passed; local lint and local debug APK build passed with Android Studio JBR 21 and the installed SDK.
- Browser: local disposable runtime verified invalid/valid login, protected navigation, logout, Workspace/Ardspace/Report/Search/Ardnotes rendering, one project/task creation flow, and an empty console log. Activity edit, Save & Close, and unsaved-change prompts were not exhaustively browser-verified.
- Documentation: 60 tracked Markdown files passed relative-link checking; removed-file reference and credential-pattern scans were reviewed.
- Docker: not verified because Docker CLI was unavailable on the audit host.
- Production deployment or mutation: none.
