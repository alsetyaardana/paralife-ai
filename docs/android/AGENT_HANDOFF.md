# Agent Handoff - Paralife Android

## Roles

| Role | Holder |
|------|--------|
| Owner | Alindra Setya Ardana |
| PM | ChatGPT |
| Executor | Claude Code |
| UI Design | Stitch |

## Product direction

**[Confirmed]** The backend (FastAPI/SQLite) is the single shared data layer for both clients.

**Web client** (`backend/`) - full management interface. Remains active during Android development.

**Android client** (`android/`) - daily execution client: fast actions, today's view, quick capture, Quick Expense, Focus Timer. Not a replacement for the web client.

## Repository structure

```
Paralife AI/                  <- main branch, web source of truth
  backend/                     <- FastAPI backend + Jinja2 frontend

Paralife Android Worktree/    <- feature/android-tasks branch
  android/                    <- Android project root
  design/stitch/android/      <- Stitch exports copied here for reference
  docs/android/               <- Android documentation
  backend/                     <- backend copy on this branch with Android-required API additions
```

## Protected paths

Never modify these in the main worktree:
- `backend/`
- `backend/data/paralife-ai.db`
- `backend/data/uploads/`
- `backend/.env`

The `backend/` directory in the Android worktree may be modified only for Android-required backend additions. Changes must not break the web client.

## Development rules

- Native Jetpack Compose only. No WebView. No HTML bridge.
- Do not add JWT, bearer token, refresh token, or new auth mechanisms.
- Do not merge `feature/android-foundation` into `main` without explicit owner approval.
- Do not commit or push without explicit authorization.
- Build using Android Studio JBR 21 (`JAVA_HOME = C:\Program Files\Android\Android Studio\jbr`).
- Test only against isolated local backend + local dev DB. Do not hit production Docker DB (`10.10.4.200`).

## Local dev backend setup

```powershell
# 1. ADB reverse - run once per USB reconnect
adb reverse tcp:8380 tcp:8380

# 2. Start backend from Android worktree source
$env:APP_SECRET_KEY = "<any 32+ char key for local dev>"
$env:APP_HOSTS = "127.0.0.1,localhost"
$env:COOKIE_SECURE = "false"
$env:DATABASE_PATH = "C:/Users/Admin/AppData/Local/Temp/paralife-m2-device.db"
$env:UPLOAD_DIR = "C:/Users/Admin/AppData/Local/Temp/paralife-m2-device-uploads"
uvicorn app.main:app --host 127.0.0.1 --port 8380
# Run from: C:\Users\Admin\Documents\Paralife Android Worktree\source
```

Android app `BASE_URL`: `http://127.0.0.1:8380/` in `NetworkModule.kt`.

## Authentication architecture (M2 - Confirmed)

- **Session cookie**: `paralife_ai_session` set by `POST /api/login`, stored by `PersistentCookieJar`, survives force-stop.
- **CSRF token**: returned by `POST /api/login` and `GET /api/bootstrap`, stored in `CsrfStore`, injected on all mutating requests.
- **Session check**: `AuthRepository.checkSession()` calls `GET /api/bootstrap` on app start.
- **Session expiry**: `UnauthorizedInterceptor` catches 401 from any endpoint except `/api/login`, then `AuthRepository.handleSessionExpired()` clears cookies, CSRF, and auth state.
- **Logout**: `MoreScreen` `Keluar` calls `POST /api/logout`, clears cookie jar and CSRF store, returns to Login.
- **Auth state**: `Loading` -> `Authenticated(username)` / `Unauthenticated` / `Error(message)`.
- **Nav gate**: `ParalifNavGraph` shows `LoginScreen` unless authenticated.

## M2 backend additions (Android worktree source only)

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/login` | POST | none | JSON login, sets cookie, returns `{csrf_token, user}` |
| `/api/logout` | POST | cookie | JSON logout, destroys session, deletes cookie |

Removed:
- `/api/ping` - spike-only CSRF diagnostic endpoint removed before M3.

## M2 closeout verification

- Physical device: Infinix X6879 over ADB.
- Local backend: `127.0.0.1:8380`, ADB reverse, temp SQLite DB only.
- Logout result: after tapping `Keluar`, app returned to Login, `auth_sessions` count dropped from `1` to `0`, and force-stop/relaunch remained unauthenticated.
- Android checks: `assembleDebug` and `test` pass.
- Backend checks: `tests/test_auth.py` passes 7/7; `compileall app` passes.

## M3 backend foundation

Branch: `feature/android-backend-foundation`, based on `b80b61a`.

Backend-only additions:
- SQLite WAL is enabled in the SQLAlchemy SQLite connect hook.
- `app.core.dates` provides UTC timestamp helper plus `Asia/Jakarta` business date helpers.
- Server-side implicit "today" defaults use WIB business date while timestamps remain UTC.
- New Android-facing APIs use `{"detail":{"error":{"code","message"}}}` for their own validation errors.

Read-only endpoints:

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/command-day` | GET | cookie | Command Day date, scheduled timeboxes, active routines |
| `/api/workspace/projects` | GET | cookie | Workspace project list |
| `/api/workspace/tasks` | GET | cookie | Workspace task list |
| `/api/ardspace/routines` | GET | cookie | Ardspace routine list |
| `/api/timeboxes?date=YYYY-MM-DD` | GET | cookie | Scheduled task/activity list for one date |

Verification expectations:
- Full backend tests pass: 24/24.
- Backend compile passes.
- WAL test confirms `PRAGMA journal_mode=wal`.
- WIB boundary test confirms UTC evening maps to next Asia/Jakarta business date.
- `/api/bootstrap` and web `/login` remain compatible.

Do not implement drag-to-reorder, note editing, AI features, or Focus Timer in M3.
Do not implement Finance or Android UI in M3 backend foundation.

## M4 Today / Command Day

Branch: `feature/android-today`, based on completed M3.

Android additions:
- `TodayScreen` now loads real data from `GET /api/command-day`.
- `TodayViewModel` and `TodayRepository` manage loading, refresh, network error, and content state.
- Transport DTOs live in `core/network/ApiModels.kt`; Today UI models and mapping live in `feature/today/TodayModels.kt`.
- Today shows current date, scheduled tasks/activities, overdue items, upcoming timeboxes, routine status, empty state, and overloaded state.
- Existing bottom navigation and Stitch Tactical Calm styling are preserved.
- Finance remains a placeholder.

Backend delta:
- `GET /api/command-day` keeps the existing payload and adds backward-compatible `overdue` and `routine_logs`.
- `/api/bootstrap` and legacy web auth behavior remain unchanged.

M4 physical-device verification:
- Device: Infinix `9526213000005181` via ADB.
- Local backend: `127.0.0.1:8380`, ADB reverse, isolated `.tmp/paralife-m4-device.db`.
- Login: `testuser` / `password123` in the isolated local DB.
- Confirmed Today data load, overdue display, upcoming display, routine status (`1/2 selesai`), refresh, empty state, session-expired return to Login, network error state, and no crash on missing/empty data.

M4 checks:
- Android: `.\gradlew.bat assembleDebug test` passes.
- Backend: `..\.venv\Scripts\python.exe -m pytest tests -v --tb=short` from `backend/` passes when `APP_SECRET_KEY`, `DATABASE_PATH`, and `UPLOAD_DIR` point to writable local paths.

## M5 Projects, Tasks & Activities

Branch: `feature/android-tasks`, based on completed M4.

Android additions:
- `TasksScreen` now loads backend projects, tasks, and standalone activities.
- `TasksViewModel` and `TasksRepository` manage loading, refresh, filters, project detail, mutations, validation/save errors, and content state.
- Transport DTOs live in `core/network/ApiModels.kt`; M5 UI models and mapping live in `feature/tasks/TasksModels.kt`.
- Projects support Work / Personal module filtering, status filtering, progress, and detail navigation.
- Project detail shows title, status, deadline, progress, active tasks, overdue tasks, completed tasks, add task, edit task, status update, and delete confirmation.
- Standalone activities are listed separately and have create/edit forms.
- M5 form usability pass replaced dense chip/text-date forms with clearer labels, required title errors, dropdown selectors, Material3 date picker for dates, number keyboard for numeric fields, scrollable content, and inline Save / Cancel actions.
- Existing bottom navigation and Stitch Tactical Calm styling are preserved.
- Finance remains a placeholder.

Backend delta:
- `GET /api/workspace/activities` was added for Android-facing standalone activity reads.
- `tasks.deadline` and `activities.deadline` were added as nullable, backward-compatible fields.
- Existing task/activity mutation routes are reused.
- `/api/bootstrap` and legacy web auth behavior remain unchanged.

M5 physical-device verification:
- Device: Infinix `9526213000005181` via ADB.
- Local backend: `127.0.0.1:8380`, ADB reverse, isolated M5 verification SQLite DBs under `.tmp/`.
- Login: `testuser` / `password123` in the isolated local DB.
- Confirmed project list load, project detail load, task create, task edit, task status update, standalone activity rendering, invalid blank activity input rejection, session-expired return to Login, and no crash on missing/empty data.
- Activity create through the physical UI now works after carrying the default workspace `category_id` from `/api/bootstrap` into new activity forms.
- Activity edit through the physical UI is verified; edited title appeared in Android and `/api/bootstrap`.
- Task delete cancel is verified; confirmation dialog appeared, `Batal` preserved the task, and no error state appeared.
- Task delete confirm is verified; `Hapus` removed the task, refresh kept it absent, and `/api/bootstrap` no longer returned it.

M5 checks:
- Android: `.\gradlew.bat assembleDebug test` passes when run with Android Studio JBR (`JAVA_HOME=C:\Program Files\Android\Android Studio\jbr`). The host default Java 25.0.3 is incompatible with the current Gradle/Kotlin stack.
- Backend: `..\.venv\Scripts\python.exe -m pytest tests` from `backend/` passes 24/24 when `APP_SECRET_KEY`, `DATABASE_PATH`, and `UPLOAD_DIR` point to writable local paths.
- Web compatibility: local web dashboard `/` returned `200`; `/api/bootstrap` saw updated task and activity data after Android/API mutations.

Deferred M6 polish:
- Timebox start/end remain text inputs (`HH:MM`) on Task and Activity forms; consider replacing with a picker or constrained input in M6.

Do not implement full Daily Planner, Focus, Quick Capture, Finance, bulk edit, drag reorder, or M6 work from this branch.

## M6 Daily Planner & Timebox

Branch: `feature/android-planner`, based on completed M5.

Android additions:
- New `feature/planner` package: `PlannerModels`, `PlannerRepository`, `PlannerViewModel`, `PlannerScreen`.
- `PlannerScreen` is a non-bottom-nav screen reachable via `MoreScreen` → "Perencana Harian" button → `navController.navigate("planner")`.
- Back navigation via `popBackStack()` from `NavGraph`.
- Date navigation row with WIB business date as default; `LocalDate.now(ZoneId.of("Asia/Jakarta"))`.
- `ModalBottomSheet` flow: PickSource → PickItem → EditForm (skipPartiallyExpanded=true).
- Material 3 `TimePicker` (clock mode, `is24Hour=true`) wrapped in `AlertDialog`.
- Material 3 `DatePickerDialog` with UTC epoch millis ↔ `LocalDate` conversion.
- Delete = `PATCH /api/timeboxes/{entityType}/{itemId}` with all null timebox fields; keeps Task/Activity intact.
- `PlannerSheet` sealed interface manages sheet state machine: None, PickSource, PickItem, EditForm, ConfirmDelete.
- `PlannerUiState` sealed interface: Loading, Content(items, isRefreshing), Error(message).
- Client-side validation in `saveForm()`: blank end ≤ start blocks submit before API call.

Backend delta:
- `GET /api/timeboxes?date=YYYY-MM-DD` — returns `{"date": ..., "items": [...]}` using existing `scheduled_items()` helper.
- `PATCH /api/timeboxes/{entity_type}/{item_id}` — updates only `timebox_date/start/end`, enforces `end > start` server-side.
- `TimeboxPatchIn` Pydantic model with `@field_validator("timebox_end")` for validation.
- 10 new backend tests in `backend/tests/test_planner.py`; total 34/34 pass.
- `/api/command-day` already returns timeboxes; Today screen syncs automatically without additional endpoints.

M6 physical-device verification:
- Device: Infinix `9526213000005181` via ADB.
- Local backend: `127.0.0.1:8380`, ADB reverse; `.env` file in `backend/` (gitignored).
- Login credentials: `testadmin / paralife2026test` (in main project's `data/paralife-ai.db`).
- Confirmed: Create (Task + Activity), Edit date/time, Validation error, Delete Cancel, Delete Confirm, Empty state, Network error + Coba lagi, Session expiry, Today sync.

M6 checks:
- Android: `.\gradlew.bat assembleDebug` passes with `JAVA_HOME=C:\Program Files\Android\Android Studio\jbr`.
- Backend: 34/34 tests pass (`..\.venv\Scripts\python.exe -m pytest tests -v` from `backend/`).

Do not implement Routine/check-in, Focus, Quick Capture, Search, Finance, Drag-and-drop, Calendar integration, Notification, Recurring scheduling, or M7 work from this branch.
Do not merge `feature/android-planner` to `main` without explicit owner approval.

## M7 Areas, Routines & Check-in

Branch: `feature/android-routines`, based on completed M6 (`046dfe9`).

Android additions:
- New `feature/routines` package: `RoutinesModels`, `RoutinesRepository`, `RoutinesViewModel`, `RoutinesScreen`.
- `RoutinesScreen` is a non-bottom-nav screen reachable via `MoreScreen` → "Rutinitas" button → `navController.navigate("routines")`.
- Area sections with color dot, routine count, sort by `sort_order`.
- Routine rows show title, cadence label, estimate, and today's done/undone status icon.
- `RoutineDetailSheet` (ModalBottomSheet): title, meta chips, description, checklist (parsed from raw text), complete/uncomplete button, history (last 14 logs).
- `isDoneToday` derived from `routine.last_done_date == LocalDate.now(WIB).toString()`.
- Complete: POST `/api/routines/{id}/complete` with WIB today date.
- Uncomplete: DELETE `/api/routines/{id}/complete?date=...`.
- History: GET `/api/routines/{id}/logs` (last 30 from server, display 14).
- Today sync: `last_done_date` updated on complete — Today screen reflects on next refresh.
- States: Loading, Content(areas, routines, isRefreshing), Error(message). Sheet: None, Detail(routine, logs, isLoadingLogs, isSaving).

Backend delta:
- `GET /api/ardspace/areas` — ardspace areas list (auth: cookie only, no CSRF).
- `DELETE /api/routines/{id}/complete?date=YYYY-MM-DD` — uncomplete; recalculates `last_done_date` from remaining logs.
- `GET /api/routines/{id}/logs` — last 30 logs for a routine (auth: cookie only, no CSRF).
- 15 new backend tests in `backend/tests/test_routines.py`; total 49/49 pass.
- `/api/bootstrap`, `/api/ardspace/routines`, and all legacy routes remain compatible.

M7 automated verification:
- Android: `.\gradlew.bat assembleDebug` PASS + `.\gradlew.bat testDebugUnitTest` PASS.
- Backend: 49/49 tests pass.

M7 physical device validation (Owner, 2026-06-29):
- Device: Infinix `9526213000005181` via ADB.
- Local backend: `127.0.0.1:8380`, ADB reverse, `.env` in `backend/` (gitignored).
- Login: `testadmin / paralife2026test` (main project DB).
- Confirmed: Area/routine UI, complete/uncomplete, history, Today sync, navigation/scroll.
- Note: Initial validation showed network error — root cause was stale backend process (without
  M7 endpoints) still running on port 8380. Resolved by killing old process and restarting
  backend with M7 source. Error state + "Coba lagi" retry flow also verified working correctly.

M7 status: **Complete**.

Do not implement Focus, Quick Capture, Search, Finance, Notifications, or M8 work from this branch.
Do not merge `feature/android-routines` to `main` without explicit owner approval.

## M8 Focus Session

Branch: `feature/android-focus`, based on completed M7 (`15ff15f`).

Android additions:
- New `feature/focus` package: `FocusModels`, `FocusRepository`, `FocusViewModel`, `FocusScreen`.
- `FocusScreen` is a non-bottom-nav screen reachable via `MoreScreen` → "Sesi Fokus" button → `navController.navigate("focus")`.
- Item picker (ModalBottomSheet): loads active tasks and activities from existing endpoints; grouped by type.
- Timer counts up (elapsed) using `viewModelScope` coroutine — survives recomposition.
- `FocusUiState` sealed interface: Idle(history, isLoadingHistory), Running(entityType, entityId, entityTitle, elapsedSeconds, isPaused), Saving, Done(session, history), Error(message).
- `FocusPickerSheet` sealed interface: None, Open(tasks, activities, isLoading).
- Jeda/Lanjutkan/Selesai/Batalkan controls.
- `hasSaved` flag prevents duplicate POST on double-tap.
- On Selesai: POST `/api/focus/sessions`, show Done screen with duration + recent history.
- On Batalkan: cancel timer, no save, return to Idle.
- History: last 20 sessions from `GET /api/focus/sessions`.
- `FocusScreen` back button from Running state cancels session before navigating out.

Backend delta:
- New `FocusSession` model in `backend/app/models.py` (table: `focus_sessions`).
- `POST /api/focus/sessions` — save completed session (CSRF required).
- `GET /api/focus/sessions` — list last 20 sessions (cookie only).
- `FocusSessionIn` schema validates `entity_type in {task, activity, None}`, `duration_seconds >= 0`.
- New router in `backend/app/features/focus/router.py`, registered in `main.py`.
- 12 new backend tests in `backend/tests/test_focus.py`; total 61/61 pass.
- Table created by `Base.metadata.create_all` on first startup — backward-compatible, no migration script.
- `/api/bootstrap` and all legacy routes unaffected.

M8 automated verification:
- Android: `.\gradlew.bat assembleDebug` PASS + `.\gradlew.bat testDebugUnitTest` PASS.
- Backend: 61/61 tests pass.

M8 physical device validation (Owner, 2026-06-29):
- Device: Infinix `9526213000005181` via ADB.
- Local backend: `127.0.0.1:8380`, ADB reverse, `.env` in `backend/` (gitignored).
- Login: `testadmin / paralife2026test` (main project DB).
- Confirmed: timer, pause/resume, finish/save (single save), cancel (no save), history, navigation continuity, error/retry.

M8 status: **Complete**.

Do not implement Quick Capture, Search, Finance, Notifications, or M9 work from this branch.
Do not merge `feature/android-focus` to `main` without explicit owner approval.

## M9 Quick Capture & AI

Branch: `feature/android-capture`, based on completed M8 (`48a68c5`).

Android additions:
- `CaptureScreen` replaces placeholder — full Quick Capture & AI implementation.
- `CaptureViewModel` and `CaptureRepository` manage parse → review → save state machine.
- `CaptureModels.kt`: `DraftItem`, `SavedCaptureItem`, `CaptureUiState` sealed interface.
- `CaptureScreen` is a bottom-nav tab (no back button); module selector (Workspace/Ardspace) on Idle state.
- AI parse flow: user inputs free text → POST `/api/ai/capture` → Review state with editable items.
- Each `DraftItem` card shows entity type chip (tappable to cycle: activity → note → task → activity), editable title, editable notes/content, delete button.
- Manual fallback: "Buat Draft Manual" creates a single "note" type draft (no category required) for offline/AI-failure use.
- `hasSaved` flag prevents duplicate POST `/api/ai/apply` on double-tap.
- ParseError state: shows error message + "Coba Lagi" + "Buat Manual" options.
- SaveError state: shows error message + "Coba Lagi" option.
- Done state: list of saved items by entity type + "Capture Lagi" button.
- No secret stored on Android — AI keys are managed server-side in `AISettings` (encrypted at rest).
- New DTOs in `core/network/ApiModels.kt`: `AiCaptureRequest`, `AiCapturedItemDto`, `AiCaptureResponse`, `AiApplyItemPayload`, `AiApplyRequest`, `AiApplySavedItemDto`, `AiApplyResponse`, `AiSettingsResponse`.
- New service methods in `ParalifApiService.kt`: `aiCapture`, `aiApply`, `aiSettings`.

Backend delta:
- No new endpoints. Uses existing `/api/ai/capture` (POST, CSRF) and `/api/ai/apply` (POST, CSRF).
- AI keys remain encrypted in `AISettings` table — no secret exposure to Android.
- 17 new backend tests in `backend/tests/test_capture.py`; total 78/78 pass.

M9 automated verification:
- Android: `.\gradlew.bat assembleDebug` PASS + `.\gradlew.bat testDebugUnitTest` PASS.
- Backend: 78/78 tests pass.

M9 physical device validation (Owner, 2026-06-29):
- Device: Infinix `9526213000005181` via ADB.
- Local backend: `127.0.0.1:8380`, ADB reverse, `.env` in `backend/` (gitignored, uses production APP_SECRET_KEY).
- Login: `testadmin / paralife2026test` (main project DB).
- Confirmed: AI parse, review/edit draft, type switching, manual fallback, save tanpa duplicate, hasil muncul di Tasks/Activities, session-expired redirect ke Login.

Bugfixes during validation:
- `TasksScreen` auto-refresh: `LaunchedEffect(Unit) { viewModel.refresh() }` — commit `c599a77`.
- `.env` APP_SECRET_KEY fix (local only, gitignored) — production key required for DeepSeek decryption.

M9 status: **Complete**.

Do not implement Search, Finance, Notifications, or M10 work from this branch.
Do not merge `feature/android-capture` to `main` without explicit owner approval.

## M10 Search, More & System States

Branch: `feature/android-search-more`, based on completed M9 (`4d1e590`).

Android additions:
- New `feature/search` package: `SearchModels`, `SearchRepository`, `SearchViewModel`, `SearchScreen`.
- `SearchScreen` reachable from Today top bar, Tasks top bar, and More → "Cari" button.
- `SearchUiState` sealed interface: Idle / Loading / Results / Empty / Error.
- Debounce 400ms via `Job` cancellation in `SearchViewModel.onQueryChange`.
- Results grouped by entity type: Proyek / Tugas / Aktivitas / Rutinitas / Catatan.
- Note tap → `NoteDetailSheet` (ModalBottomSheet, skipPartiallyExpanded=true).
- Task/Project/Activity tap → Tasks tab with `restoreState = false` (force refresh).
- Routine tap → Routines screen.
- `MoreScreen` updated: username + account card, "Cari" button, `BuildConfig.VERSION_NAME` footer.
- `TodayScreen` and `TasksScreen` updated: `onNavigateSearch` param + search icon in top bar.
- `NavGraph` updated: username extracted from `AuthState.Authenticated(username)`, passed through `MainGraph` to `MoreScreen`.
- `build.gradle.kts` updated: `buildConfig = true` in `buildFeatures`.

Backend delta:
- `GET /api/search?q=&limit=20` — cross-entity search (Project, Task, Activity, Routine, Note), cookie auth, no CSRF.
- Case-insensitive LIKE search; archived excluded; Note searches title OR content (content truncated 200 chars).
- Per-type cap: `max(3, limit // 5)`.
- New router in `backend/app/features/search/router.py`, registered first in `main.py`.
- 16 new backend tests in `backend/tests/test_search.py`; total 93/93 pass.

M10 automated verification:
- Android: `.\gradlew.bat assembleDebug` PASS + `.\gradlew.bat testDebugUnitTest` PASS.
- Backend: 93/93 tests pass.

M10 physical device validation (Owner, 2026-06-29):
- Device: Infinix `9526213000005181` via ADB.
- Local backend: `127.0.0.1:8380`, ADB reverse, worktree source (M10 branch required for `/api/search`).
- Login: `testadmin / paralife2026test` (main project DB).
- Confirmed: Search Project/Task/Activity/Routine/Note, result grouping dengan section header, NoteDetailSheet, Idle/Empty/Error/Retry states, search entry dari Today/Tasks/More, account card username, build info footer.

M10 status: **Complete**.

Do not implement Finance, Notifications, or M11 work from this branch.
Do not merge `feature/android-search-more` to `main` without explicit owner approval.

## M11 Android MVP & Shared API Stabilization

Branch: `feature/android-stabilization`, based on completed M10 (`4787188`).

Android additions:
- Pull-to-refresh (`PullToRefreshBox`, M3 experimental) on Today, Tasks (Content state), Routines.
- `TasksUiState.Content.isRefreshing` added; `TasksViewModel.refresh()` sets flag for PTR indicator.
- `RoutinesViewModel.completeRoutineQuick()` and `uncompleteRoutineQuick()` added (unused by UI — deferred).
- `RoutinesScreen` TopBar: raw `TopAppBar` replaced with `ParalifTopBar` (design consistency).
- **Top inset gap fixed**: `contentWindowInsets = WindowInsets(0)` on outer Scaffold in `NavGraph.kt`.
- Long-press quick actions: **removed** after Owner feedback — two-step popup was inefficient; inline buttons retained.
- Swipe between tabs: **SKIPPED** — TodayScreen horizontal scroll conflict.
- Swipe-back: **built-in via Android system gesture** — no code needed.

No backend changes. 93/93 tests unchanged.

New doc: `docs/android/API_STABILIZATION.md` — full API inventory, auth/CSRF/timezone contract,
known debt, Web Redesign and Ardfinance Core readiness notes.

M11 automated verification:
- Android: `.\gradlew.bat assembleDebug` PASS + `.\gradlew.bat testDebugUnitTest` PASS.
- Backend: 93/93 tests PASS.

M11 physical device validation (Owner, 2026-06-29):
- Device: Infinix `9526213000005181` via ADB.
- Confirmed: PTR on Today/Tasks/Routines, navigation and layout safe, top inset gap resolved, no regression.

M11 status: **Complete**.

Do not implement Finance, or M12 work from this branch.
Do not merge `feature/android-stabilization` to `main` without explicit owner approval.
