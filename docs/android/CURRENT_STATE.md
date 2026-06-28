# Current State - M3 Backend Foundation

**Milestone:** M3 Backend Foundation
**Date closed:** 2026-06-29
**Branch:** `feature/android-backend-foundation`
**Worktree:** `C:\Users\Admin\Documents\Paralife Android Worktree\`

## Build status

| Check | Result |
|-------|--------|
| Android build | Not run for M3 - backend-only milestone |
| Backend tests | PASS - 24/24 |
| Backend compile | PASS - `python -m compileall app` |
| SQLite WAL | PASS - `PRAGMA journal_mode=wal` |
| WIB boundary tests | PASS |

## M2 baseline

M2 closed at commit `b80b61a` with native Android foundation and cookie-session authentication.

## M3 implemented

- [Confirmed] SQLite connection hook enables `PRAGMA journal_mode=WAL`, foreign keys, and busy timeout.
- [Confirmed] Shared business-date helper uses `Asia/Jakarta` from settings while timestamps remain UTC-naive for SQLite.
- [Confirmed] Python runtimes without IANA `tzdata` fall back safely to UTC+7 for `Asia/Jakarta`.
- [Confirmed] Server-local date defaults replaced where backend code supplied implicit "today" values.
- [Confirmed] New Android-facing APIs use a small JSON error shape: `{"detail":{"error":{"code","message"}}}`.
- [Confirmed] `/api/bootstrap` and existing web auth routes remain compatible.

## M3 endpoints

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/command-day` | GET | cookie | Returns target date, today in WIB, scheduled task/activity timeboxes, active routines |
| `/api/workspace/projects` | GET | cookie | Returns workspace projects |
| `/api/workspace/tasks` | GET | cookie | Returns workspace tasks with project name/module metadata |
| `/api/ardspace/routines` | GET | cookie | Returns Ardspace routines |
| `/api/timeboxes?date=YYYY-MM-DD` | GET | cookie | Returns scheduled task/activity items for one business date |

## Verification

- Existing tests pass: 18/18 pre-M3 tests still green.
- New endpoint tests pass: 6/6 M3 tests.
- WAL confirmed with `PRAGMA journal_mode=wal`.
- WIB boundary test confirms UTC evening maps to next Asia/Jakarta date.
- `/api/bootstrap` still returns CSRF and existing payload shape.
- Web `/login` still redirects after valid credentials.

## Remaining risks

1. **Inter font not loaded** - `FontFamily.SansSerif` placeholder. Deferred from M1.
2. **Command Day payload is backend foundation only** - Android UI consumption is not implemented in this milestone.
3. **No Finance endpoints** - explicitly deferred.

## Next milestone

M3 Android integration can consume these read-only backend endpoints. Finance remains out of scope.
