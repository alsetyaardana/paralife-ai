# Current State - Milestone A: Production Backend Connectivity

**Milestone:** Milestone A — Point Paralife Android to the production backend
**Date:** 2026-07-01
**Branch:** `feature/android-production-backend`
**Worktree:** `C:\Users\Admin\Documents\Paralife Android Worktree\`

## Build status

| Check | Result |
|-------|--------|
| Unit tests (`testLocalDebugUnitTest`, `testProductionDebugUnitTest`) | PASS |
| Lint (`lintLocalDebug`, `lintProductionDebug`) | PASS (0 lint errors; 8 pre-existing deprecation warnings, unrelated to this milestone) |
| Build `assembleLocalDebug` | PASS |
| Build `assembleProductionDebug` | PASS |
| Build `assembleProductionRelease` | PASS (unsigned — no signing config exists in the project) |
| Physical device | PASS — Xiaomi tablet `2405CRPFDG`, Android 16 (SDK 36), serial `ccf2438e`, Owner-driven login/logout, 2026-07-01 |

## Environment inventory

| Environment | BASE_URL | Variant(s) | Notes |
|---|---|---|---|
| Local dev | `http://127.0.0.1:8380/` | `localDebug`, `localRelease` | Requires `adb reverse tcp:8380 tcp:8380`. `applicationIdSuffix = ".local"` — installs alongside production build. |
| Production | `https://hub.alindra.my.id/` | `productionDebug`, `productionRelease` | HTTPS only, no cleartext exception at any build type. |

Previous state: a single hardcoded `const val BASE_URL = "http://127.0.0.1:8380/"` in `NetworkModule.kt` — no production configuration existed prior to this milestone.

## Milestone A implemented

- Added `environment` flavor dimension (`local` / `production`) to `app/build.gradle.kts`, each supplying `BuildConfig.BASE_URL`.
- `NetworkModule.kt` now reads `BuildConfig.BASE_URL` / `BuildConfig.DEBUG` — no hardcoded environment URL remains in application code.
- Split `network_security_config.xml`: main (release/production) permits no cleartext at all; `src/debug/res/xml/network_security_config.xml` overrides with a `127.0.0.1`-only exception for local dev.
- `HttpLoggingInterceptor` logs `Level.BODY` only in debug builds (`Level.NONE` otherwise) and redacts `Cookie`, `Set-Cookie`, `X-CSRF-Token`, `Authorization` headers unconditionally.
- Added unit tests: `EnvironmentConfigTest` (real per-flavor `BuildConfig` values), `UnauthorizedInterceptorTest`, `CsrfInterceptorTest` (MockWebServer-based).
- See [DECISIONS.md](DECISIONS.md) for the rationale.

## Authentication flow (confirmed unchanged, verified against production)

- Cookie `paralife_ai_session` (HttpOnly, `Secure` in production) persisted via `PersistentCookieJar` (SharedPreferences).
- CSRF token obtained from `/api/bootstrap` or `/api/login` → `CsrfStore` → `CsrfInterceptor` adds `X-CSRF-Token` on all non-GET/HEAD requests.
- `UnauthorizedInterceptor` catches 401 (excluding `/api/login` itself) → `AuthRepository.handleSessionExpired()` clears cookies/CSRF → `NavGraph` routes to `LoginScreen`.
- Logout (`Keluar` in More screen) calls `POST /api/logout`, clears local cookie jar + CSRF store regardless of server response (best-effort).
- 422/500/timeout/DNS failure/no-internet: caught generically via `runCatching` in each feature repository, surfaced as a connectivity error message ("Tidak dapat memuat ... Periksa koneksi lalu coba lagi.") — pre-existing pattern, confirmed working against production during offline testing.
- All backend endpoints used by Android are `/api/*` JSON routes. No `/app` or HTML `/login` routes are used by the Android client.

## Files changed

- `android/app/build.gradle.kts` — product flavors, test dependencies
- `android/app/src/main/java/com/paralife/ai/core/network/NetworkModule.kt` — BuildConfig-driven BASE_URL, gated/redacted logging
- `android/app/src/main/res/xml/network_security_config.xml` — no cleartext exceptions (release/production)
- `android/app/src/debug/res/xml/network_security_config.xml` — new; debug-only `127.0.0.1` cleartext exception
- `android/gradle/libs.versions.toml` — added `okhttp-mockwebserver`, `coroutines-test`
- `android/app/src/test/java/com/paralife/ai/core/network/EnvironmentConfigTest.kt` — new
- `android/app/src/test/java/com/paralife/ai/core/network/UnauthorizedInterceptorTest.kt` — new
- `android/app/src/test/java/com/paralife/ai/core/network/CsrfInterceptorTest.kt` — new

## ADB / device verification (2026-07-01)

- Device: Xiaomi `2405CRPFDG` ("dizi_global"), Android 16 (SDK 36), 1600x2560 @ 320dpi, serial `ccf2438e`.
- Installed variant: `productionDebug`, package `com.paralife.ai`, versionName `1.0.0`.
- Install required Owner approval on-device (MIUI "Install via USB" confirmation) — not something `adb install -r` alone could push through.
- Production health reachable from the Android networking stack (bootstrap → 401 → graceful LoginScreen on a fresh install, no crash, no TLS/cleartext errors in logcat).
- Owner logged in on-device with real production credentials (Claude did not see or type the password). Session (`Halo, Rian`) and real production data confirmed on: Today (command day, workload, routines), Tasks/Workspace (real POC/project names), Routines (Mandarin/English/Health areas), Search (`POC` query returned real production projects with working on-screen keyboard input).
- Logout (`Keluar`) returned to LoginScreen; force-stop + relaunch after logout stayed on LoginScreen (session correctly cleared, not silently re-authenticated).
- Re-login, then force-stop + relaunch: session persisted, landed directly on authenticated Today screen (no re-login required).
- Offline handling: Wi-Fi disabled → login attempt showed "Tidak dapat terhubung ke server." inline, no crash; Wi-Fi re-enabled → connectivity to `hub.alindra.my.id` confirmed via ping, subsequent login succeeded.
- Portrait and landscape both checked: bottom nav, Today scrolling, Tasks/Workspace list rendering, Search keyboard input — no stretching, clipping, or broken layout observed in either orientation.
- No accidental writes: only navigation, search (read-only), login, and logout were exercised. No create/edit/delete controls were tapped.
- `adb logcat` reviewed for the full session: zero `FATAL EXCEPTION` entries, no TLS/cleartext/cookie/CSRF errors from `com.paralife.ai`.

## Not verified

- Finance module — out of scope for this milestone (still an unwired placeholder screen, `FinanceScreen.kt`).
- Phone UI/responsiveness — tablet-only verification per milestone scope. **Do not treat this as phone-verified.**
- `productionRelease` was build-verified only (unsigned APK — no signing config exists in the project) — not installed or run on-device.
- 403/CSRF-rejection has no dedicated global handler (unlike 401); it falls through to each feature's generic connectivity-error message. Covered by `CsrfInterceptorTest` at the interceptor level only, not as an end-to-end on-device CSRF-rejection test (would require deliberately corrupting the CSRF token against production, which was not attempted).

## Known risks

- `productionRelease` has no signing configuration in the repository — a real signing config will be needed before this variant can ever be installed for release testing or distribution.
- Generic per-feature error messages ("Periksa koneksi lalu coba lagi.") do not distinguish DNS failure / timeout / 500 / 422 from each other in the UI — acceptable for this milestone's read-only connectivity scope, but worth revisiting if more precise user-facing diagnostics become a requirement.

## Recommended next milestone

- Finance module implementation (explicitly deferred, per milestone non-goals).
- Phone UI responsive verification (separate from this tablet-only pass).
- Signing configuration for `productionRelease` if/when real device distribution is needed.

## Milestone A status: Complete

DEVICE VERIFIED — TABLET. PHONE UI NOT YET VERIFIED. FINANCE INTEGRATION NOT STARTED.

Do not merge `feature/android-production-backend` to `main` without explicit owner approval.
