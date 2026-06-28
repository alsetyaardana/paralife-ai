# Current State - M4 Today / Command Day

**Milestone:** M4 Today / Command Day
**Date closed:** 2026-06-29
**Branch:** `feature/android-today`
**Worktree:** `C:\Users\Admin\Documents\Paralife Android Worktree\`

## Build status

| Check | Result |
|-------|--------|
| Android build | PASS - `.\gradlew.bat assembleDebug test` |
| Android unit tests | PASS |
| Backend tests | PASS - 24/24 |
| Physical device | PASS - Infinix `9526213000005181` via ADB |
| Existing web compatibility | PASS - backend tests keep `/api/bootstrap` and web login coverage green |

## M2 baseline

M2 closed at commit `b80b61a` with native Android foundation and cookie-session authentication.

## M4 implemented

- [Confirmed] Android Today placeholder replaced with real `GET /api/command-day` data.
- [Confirmed] Today screen shows current date, scheduled tasks/activities, overdue items, upcoming timeboxes, routine status, empty state, and overloaded state.
- [Confirmed] Loading, manual refresh, network error, and session-expired flows are handled through the existing auth stack.
- [Confirmed] API DTOs are separate from Today UI models and mapping logic.
- [Confirmed] Stitch Tactical Calm visual language and existing bottom navigation are preserved.
- [Confirmed] Finance remains a placeholder.

## M4 API delta

`GET /api/command-day` remains the source for Today and now includes two backward-compatible fields:

- `overdue`: unfinished task/activity timeboxes before the target date.
- `routine_logs`: routine completion logs for the target date.

No changes were made to `/api/bootstrap` or legacy web behavior.

## Verification

- Android build and unit tests pass.
- Backend tests pass: 24/24.
- Physical device verification used isolated local backend/database, ADB reverse, and debug APK install.
- Confirmed Today data loads with scheduled tasks, activities, overdue item, upcoming section, and routine status.
- Confirmed refresh updates the screen.
- Confirmed empty state after clearing scheduled/routine data.
- Confirmed session expiry by deleting `auth_sessions`; refresh returned to Login.
- Confirmed network error state by stopping backend; refresh showed retryable error instead of crashing.
- Confirmed missing/empty data does not crash the Today screen.

## Remaining risks

1. **Inter font not loaded** - `FontFamily.SansSerif` placeholder. Deferred from M1.
2. **No pull-to-refresh gesture** - M4 uses an explicit refresh icon to stay within current dependencies.
3. **No Today item actions** - creation/editing/completion remain out of scope.
4. **No Finance endpoints** - explicitly deferred.

## Next milestone

M5 can build the next approved Android milestone. Do not start Planner, Focus, Finance, Quick Capture, or task editing from M4.
