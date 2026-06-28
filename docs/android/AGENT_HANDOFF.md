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

**Web client** (`source/`) - full management interface. Remains active during Android development.

**Android client** (`android/`) - daily execution client: fast actions, today's view, quick capture, Quick Expense, Focus Timer. Not a replacement for the web client.

## Repository structure

```
Paralife AI/                  <- main branch, web source of truth
  source/                     <- FastAPI backend + Jinja2 frontend

Paralife Android Worktree/    <- feature/android-foundation branch
  android/                    <- Android project root
  design/stitch/android/      <- Stitch exports copied here for reference
  docs/android/               <- Android documentation
  source/                     <- backend copy on this branch with Android-required API additions
```

## Protected paths

Never modify these in the main worktree:
- `source/`
- `source/data/paralife-ai.db`
- `source/data/uploads/`
- `source/.env`

The `source/` directory in the Android worktree may be modified only for Android-required backend additions. Changes must not break the web client.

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

## M3 objective - Today + Finance real data

**Scope:**
1. `GET /api/today` - backend endpoint returning today's timeboxed tasks + active routines.
2. `GET /api/finance/transactions` - transaction list (Ardfinance, `fin_` prefix).
3. `POST /api/finance/transactions` - Quick Expense entry, CSRF-protected.
4. Today screen shows real data.
5. Finance screen shows real transaction list + Quick Expense form.
6. WAL mode on local SQLite backend.

Do not implement drag-to-reorder, note editing, AI features, or Focus Timer in M3.
