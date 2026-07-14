# Android Architecture

Last source review: 2026-07-14.

Android is the daily-execution client. It consumes the shared FastAPI API and must not duplicate backend business rules.

## Layers

```text
Compose screen/navigation
        |
     ViewModel
        |
    Repository
        |
Retrofit/OkHttp DTOs + cookie/CSRF interceptors
        |
Shared FastAPI backend
```

- DTOs mirror backend JSON and remain separate from UI/domain models.
- Repositories own API calls and error mapping.
- ViewModels own lifecycle-aware UI state, refresh, validation coordination, and duplicate-submit guards.
- Compose screens render state, preserve input on recoverable errors, and follow navigation/inset/accessibility conventions.
- Hilt provides established dependencies. Do not create parallel network stacks for individual features.

## Active feature packages

Source includes auth, today/command-day, tasks, planner, routines, focus, capture, search, finance, more/status, navigation, networking, and shared design-system packages. The exact package tree in `android/app/src/main/java/com/paralife/ai/` is authoritative.

## Security and data

- Session cookie is the authentication mechanism; no JWT.
- Login/bootstrap supplies CSRF; mutations attach it; logout/401 clears session state.
- Build variants define local versus production base URLs; secrets are not embedded in client source.
- Money uses integer rupiah/`Long`, not floating point.
- Date-only backend fields remain date-only; timezone-sensitive calculations follow the backend's Asia/Jakarta business date.

## Verification

JVM tests, lint, APK build, instrumented tests, emulator checks, device checks, and physical owner validation are distinct claims. Current audit status is recorded in [CURRENT_STATE.md](CURRENT_STATE.md).
