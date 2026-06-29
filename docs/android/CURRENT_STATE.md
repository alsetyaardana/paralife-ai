# Current State - M7 Areas, Routines & Check-in

**Milestone:** M7 Areas, Routines & Check-in
**Date closed:** 2026-06-29
**Branch:** `feature/android-routines`
**Worktree:** `C:\Users\Admin\Documents\Paralife Android Worktree\`

## Build status

| Check | Result |
|-------|--------|
| Android build | PASS - `.\gradlew.bat assembleDebug` |
| Android unit tests | PASS - `.\gradlew.bat testDebugUnitTest` |
| Backend tests | PASS - 49/49 (34 existing + 15 new) |
| Physical device | PASS - Infinix `9526213000005181` via ADB, Owner validated |
| Existing web compatibility | PASS - `/api/bootstrap` and legacy routes unaffected |

## M7 implemented

- [Confirmed] Rutinitas screen accessible from More tab via "Rutinitas" button.
- [Confirmed] Area sections: areas displayed as section headers with color dot, routine count, and divider.
- [Confirmed] Routine rows: title, cadence label (Harian/Sen–Jum/Mingguan/Kustom), estimate minutes, done/undone status icon.
- [Confirmed] Unassigned routines (area_id = null) grouped under "Lainnya" section.
- [Confirmed] Routine detail sheet (ModalBottomSheet, skipPartiallyExpanded): title, meta chips (cadence, time_window, estimate), description, checklist, check-in, history.
- [Confirmed] Checklist: raw text parsed line-by-line, displayed as bullet list (strips markdown `- [ ]`/`- [x]`/`- ` prefixes).
- [Confirmed] Complete routine: POST `/api/routines/{id}/complete` with today's WIB date → updates `isDoneToday` state and prepends to history.
- [Confirmed] Uncomplete routine: DELETE `/api/routines/{id}/complete?date=...` → clears `isDoneToday` and removes from history list.
- [Confirmed] Today's completion status derived from `routine.last_done_date == today (WIB)`.
- [Confirmed] History: up to 14 most recent logs shown in detail sheet; loaded from `GET /api/routines/{id}/logs`.
- [Confirmed] Loading, empty, network error ("Coba lagi"), session-expired states via `UnauthorizedInterceptor`.
- [Confirmed] Refresh button (↺) in TopAppBar reloads areas + routines.
- [Confirmed] Today sync: completing a routine updates `last_done_date`; Today screen reflects this on next command-day refresh.
- [Confirmed] No regression on Auth, Today, Tasks, Activities, Planner screens (build + unit tests pass).

## M7 API delta

New backend endpoints added to `source/app/features/ardspace/router.py`:

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/ardspace/areas` | GET | cookie | Ardspace areas list, ordered by sort_order |
| `/api/routines/{id}/complete` | DELETE | CSRF | Remove check-in for a date; recalculates `last_done_date` |
| `/api/routines/{id}/logs` | GET | cookie | Last 30 check-in logs for a routine |

Existing endpoints used (no changes):
- `GET /api/ardspace/routines` — ardspace routine list
- `POST /api/routines/{id}/complete` — idempotent upsert check-in

New tests in `source/tests/test_routines.py`: 15 tests covering list areas, list routines, complete, uncomplete, logs, bootstrap compatibility.

New Android network models in `core/network/ApiModels.kt`:
- `AreaDto`, `AreasResponse`, `RoutinesResponse`, `RoutineLogsResponse`, `RoutineCompleteRequest`
- Extended `RoutineDto` with `area_id`, `checklist`, `sort_order`

## Owner physical validation (PASS — 2026-06-29)

- [Confirmed] Area list rendered with color dot, area name, routine count per area
- [Confirmed] Routine rows showing title, cadence label (Harian/Mingguan), estimate minutes
- [Confirmed] "Belum ada rutinitas di area ini." shown for areas with no routines
- [Confirmed] Complete/uncomplete routine — status updates correctly on device
- [Confirmed] History section in detail sheet — logs appear/disappear after complete/uncomplete
- [Confirmed] Today sync — completed routine reflected in Today screen after refresh
- [Confirmed] Navigation and scroll work correctly

Note: Network error state ("Coba lagi") was observed during validation due to stale backend
(old process without M7 code still running on port 8380). Resolved by restarting backend
with M7 source. The error state and retry flow themselves functioned correctly.

## Remaining risks

1. **Inter font not loaded** - `FontFamily.SansSerif` placeholder remains.
2. **Pull-to-refresh not implemented** - retry uses button only; swipe-to-refresh deferred.
3. **Area/Routine create/edit** — read-only in Android; manage via web dashboard.

## Next milestone

M8 can build the next approved Android milestone. Do not merge `feature/android-routines` to `main` without explicit instruction.
