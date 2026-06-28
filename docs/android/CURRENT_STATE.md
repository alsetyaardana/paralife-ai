# Current State - M2 Authentication Spike

**Milestone:** M2 Authentication Spike
**Date closed:** 2026-06-29
**Branch:** `feature/android-foundation`
**Worktree:** `C:\Users\Admin\Documents\Paralife Android Worktree\`

## Build status

| Check | Result |
|-------|--------|
| `assembleDebug` | PASS - `app-debug.apk` |
| `test` (unit) | PASS |
| Backend auth regression | PASS - 7/7 existing auth tests |
| Backend compile | PASS - `python -m compileall app` |

## Device verification (Infinix X6879, ADB, local backend)

Backend URL used: `http://127.0.0.1:8380/` via ADB reverse port forwarding (`adb reverse tcp:8380 tcp:8380`).

Local-only test environment:
- `DATABASE_PATH=C:/Users/Admin/AppData/Local/Temp/paralife-m2-device.db`
- `UPLOAD_DIR=C:/Users/Admin/AppData/Local/Temp/paralife-m2-device-uploads`
- `COOKIE_SECURE=false`
- Test user: `testadmin`

| Check | Result | Evidence |
|-------|--------|----------|
| Clean launch starts unauthenticated | PASS | `pm clear` + launch showed Login screen |
| Login succeeds | PASS | App moved from Login to authenticated Today screen |
| Server session created | PASS | `auth_sessions` count was `1` after login |
| `Keluar` is visible and tappable | PASS | More screen shows `Keluar` above bottom nav |
| Server session invalidated | PASS | `auth_sessions` count was `0` after tapping `Keluar` |
| Local cookies/auth state cleared | PASS | App returned to Login immediately after logout |
| Relaunch remains unauthenticated | PASS | `am force-stop` + relaunch showed Login screen |
| Dark/light theme | Not retested | Carried over from M1 |

## Implemented

- [Confirmed] `POST /api/login` - JSON endpoint, sets `paralife_ai_session` cookie, returns `{csrf_token, user}`
- [Confirmed] `POST /api/logout` - JSON endpoint, destroys session, deletes cookie
- [Removed] `POST /api/ping` - M2 spike diagnostic endpoint removed before M3
- [Confirmed] `PersistentCookieJar` - `SharedPreferences`-backed, survives force-stop, sends Secure cookies over HTTP for local native dev
- [Confirmed] `CsrfInterceptor` - adds `X-CSRF-Token` header to all non-GET/HEAD requests automatically
- [Confirmed] `UnauthorizedInterceptor` - emits 401 signal, excluding `/api/login`, then clears local auth state
- [Confirmed] `AuthRepository` - `checkSession()`, `login()`, `logout()`, `handleSessionExpired()`
- [Confirmed] `AuthViewModel` - Hilt ViewModel, exposes `StateFlow<AuthState>`
- [Confirmed] `AuthState` sealed class - `Loading`, `Authenticated(username)`, `Unauthenticated`, `Error(message)`
- [Confirmed] `LoginScreen` - Tactical Calm design tokens, username/password fields, error display, loading state
- [Confirmed] `NavGraph` - auth gate: `Loading` spinner, unauthenticated/error LoginScreen, authenticated MainGraph
- [Confirmed] `MoreScreen` - `Keluar` button wired to `onLogout` and visible above bottom navigation
- [Confirmed] `network_security_config.xml` - cleartext permitted for `127.0.0.1` only

## Route conflict review

- `/login` and `/logout` remain existing web form routes.
- `/api/login` and `/api/logout` are JSON Android endpoints and do not conflict with web routes.
- `/api/bootstrap` remains the authenticated session check and CSRF source.
- `/api/ping` was spike-only and has been removed from backend and Retrofit.

## Remaining gaps before M3

1. **Inter font not loaded** - `FontFamily.SansSerif` placeholder. Deferred from M1.
2. **Local test backend** - still requires `adb reverse tcp:8380 tcp:8380` plus local uvicorn env vars. Not production.
3. **Cookie Secure flag** - local backend uses `COOKIE_SECURE=false`; production via HTTPS should keep Secure cookies.

## Next milestone: M3 - Today Screen + Finance Screen (real data)

Objective: Replace placeholder screens with real data from backend, using the authenticated OkHttp client established in M2.

Scope candidates:
- `GET /api/today` - timeboxed tasks for today
- `GET /api/finance/transactions` - transaction list
- `POST /api/finance/transactions` - Quick Expense, CSRF-protected
