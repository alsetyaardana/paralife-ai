# Android Architecture

**Status: M11 Android MVP & Shared API Stabilization — Pending Owner physical validation (2026-06-29)**

## Stack

| Layer | Choice | Version |
|-------|--------|---------|
| Language | Kotlin | — |
| UI | Jetpack Compose + Material 3 | — |
| Navigation | Navigation Compose | 2.8.5 |
| DI | Hilt | 2.52 (KSP codegen) |
| Network | Retrofit + OkHttp | 2.11.0 / 4.12.0 |
| Serialization | Gson (via GsonConverterFactory) | — |
| State | Coroutines + StateFlow | — |
| Build | AGP 8.7.3 / Gradle 8.11.1 / KSP 2.0.21-1.0.28 | — |

**[Confirmed]** Single-activity architecture. No WebView. No HTML bridging.

## Package structure

```
com.paralife.ai
├── core/
│   ├── auth/                      # AuthRepository, AuthViewModel, AuthState
│   ├── designsystem/              # Color, Theme, Type, Shape
│   │   └── component/             # ParalifTopBar, ParalifBottomNav, ParalifPrimaryButton,
│   │                              #   ParalifSectionHeader, ParalifBasicCard,
│   │                              #   ParalifLoadingPlaceholder, ParalifEmptyPlaceholder
│   ├── navigation/                # ParalifNavGraph, TopLevelDestination
│   └── network/                   # NetworkModule, ParalifApiService, ApiModels,
│                                  #   PersistentCookieJar, SerializableCookie,
│                                  #   CsrfStore, CsrfInterceptor, UnauthorizedInterceptor
└── feature/
    ├── auth/                      # LoginScreen
    ├── today/                     # TodayScreen, TodayViewModel, TodayRepository, TodayModels
    ├── capture/                   # CaptureScreen, CaptureViewModel, CaptureRepository, CaptureModels
    ├── tasks/                     # TasksScreen, TasksViewModel, TasksRepository, TasksModels
    ├── finance/                   # FinanceScreen (placeholder)
    ├── planner/                   # PlannerScreen, PlannerViewModel, PlannerRepository, PlannerModels
    ├── routines/                  # RoutinesScreen, RoutinesViewModel, RoutinesRepository, RoutinesModels
    ├── focus/                     # FocusScreen, FocusViewModel, FocusRepository, FocusModels
    ├── search/                    # SearchScreen, SearchViewModel, SearchRepository, SearchModels
    └── more/                      # MoreScreen (username, Cari, BuildConfig footer)
```

## Navigation

Single-activity with `NavHost`. Bottom navigation hides on non-top-level screens (e.g. Planner).

### Bottom nav routes (top-level)

| Tab | Route | Label | Status |
|-----|-------|-------|--------|
| 1 | `today` | Today | Live — loads `/api/command-day` |
| 2 | `capture` | Capture | Live — Quick Capture & AI (M9) |
| 3 | `tasks` | Tasks | Live — loads projects, tasks, activities |
| 4 | `finance` | Finance | Placeholder |
| 5 | `more` | More | Live — logout + Focus / Planner / Routines navigation |

### Non-bottom-nav routes

| Route | Screen | Entry point |
|-------|--------|-------------|
| `focus` | FocusScreen | More → "Sesi Fokus" button |
| `planner` | PlannerScreen | More → "Perencana Harian" button |
| `routines` | RoutinesScreen | More → "Rutinitas" button |
| `search` | SearchScreen | Today/Tasks top bar icon, More → "Cari" button |
| `login` | LoginScreen | `UnauthorizedInterceptor` redirect / unauthenticated state |

Back navigation from `planner` uses `navController.popBackStack()`.

## Authentication

**[Confirmed]** Cookie session + CSRF for all API calls.

- `paralife_ai_session` cookie stored by `PersistentCookieJar` (SharedPreferences-backed, survives force-stop).
- CSRF token obtained from `POST /api/login` and `GET /api/bootstrap`, stored in `CsrfStore`, injected via `CsrfInterceptor` on all mutating requests.
- `UnauthorizedInterceptor` catches 401 from any non-login endpoint → calls `AuthRepository.handleSessionExpired()` → clears cookie jar, CSRF store, and auth state → app redirects to Login.
- Auth state machine: `Loading` → `Authenticated(username)` / `Unauthenticated` / `Error(message)`.

## Network layer

- **BASE_URL:** `http://127.0.0.1:8380/` (local dev via ADB reverse `tcp:8380 tcp:8380`).
- `ParalifApiService` — Retrofit interface for all endpoints (see API table below).
- `ApiModels.kt` — all request/response DTOs shared across features.
- `NetworkModule` — Hilt `SingletonComponent`, wires `OkHttpClient` + `Retrofit` + `ParalifApiService`.
- Interceptor order: `UnauthorizedInterceptor` → `CsrfInterceptor` → `HttpLoggingInterceptor`.

## Feature pattern

Each live feature follows the same layered pattern:

```
FeatureScreen.kt        — Composable UI, reads StateFlow via collectAsState()
FeatureViewModel.kt     — @HiltViewModel, holds StateFlow, calls Repository
FeatureRepository.kt    — suspend functions, calls ParalifApiService, maps DTOs to UI models
FeatureModels.kt        — UI data classes + DTO→UI mapping extension functions
```

`ApiModels.kt` in `core/network/` holds all transport DTOs to avoid duplication across features.

## Backend API (Android-facing)

All endpoints require cookie session. Mutating endpoints (`POST`, `PATCH`, `DELETE`) require `X-CSRF-Token` header.

| Endpoint | Method | Feature | Description |
|----------|--------|---------|-------------|
| `/api/login` | POST | auth | JSON login, sets cookie, returns `{csrf_token, user}` |
| `/api/logout` | POST | more | JSON logout, destroys session |
| `/api/bootstrap` | GET | auth | Session check, returns user + CSRF token |
| `/api/command-day` | GET | today | Today's date, timeboxes, routines, overdue items |
| `/api/workspace/projects` | GET | tasks | Project list |
| `/api/workspace/tasks` | GET | tasks | Task list |
| `/api/workspace/activities` | GET | tasks | Standalone activity list |
| `/api/ardspace/routines` | GET | today | Routine list |
| `/api/timeboxes` | GET | planner | Scheduled items for a given `?date=YYYY-MM-DD` |
| `/api/timeboxes/{entity_type}/{item_id}` | PATCH | planner | Update or clear timebox fields |
| `/api/ardspace/areas` | GET | routines | Ardspace area list |
| `/api/ardspace/routines` | GET | routines | Ardspace routine list |
| `/api/routines/{id}/logs` | GET | routines | Last 30 check-in logs for a routine |
| `/api/routines/{id}/complete` | POST | routines | Upsert check-in for a date (idempotent) |
| `/api/routines/{id}/complete` | DELETE | routines | Remove check-in for a date |
| `/api/focus/sessions` | POST | focus | Save a completed focus session |
| `/api/focus/sessions` | GET | focus | List last 20 focus sessions |
| `/api/ai/capture` | POST | capture | Parse free text → draft items (AI) |
| `/api/ai/apply` | POST | capture | Save list of draft items to DB |
| `/api/ai/settings` | GET | capture | Check AI provider configuration |
| `/api/search` | GET | search | Cross-entity search (Project, Task, Activity, Routine, Note) |
| `/api/workspace/tasks` | POST | tasks | Create task |
| `/api/workspace/tasks/{id}` | PATCH | tasks | Update task |
| `/api/workspace/tasks/{id}` | DELETE | tasks | Delete task |
| `/api/workspace/activities` | POST | tasks | Create activity |
| `/api/workspace/activities/{id}` | PATCH | tasks | Update activity |

## Design system

**[Confirmed]** Stitch "Tactical Calm".

Source: `design/stitch/android/tactical_calm/DESIGN.md`.

Key color roles:

| Role | Light | Dark (derived) |
|------|-------|---------------|
| primary | #041627 (Deep Navy) | #B7C8DE |
| surface | #F7FAFC | #101416 |
| surfaceContainerLowest | #FFFFFF (card bg) | #0C1012 |
| outlineVariant | #C4C6CD (card border) | #44474C |
| secondaryContainer | #D5E0F7 (nav active) | #3C475A |

Typography: Inter scale (32/24/20/18/16/14/12sp). Font currently served by `FontFamily.SansSerif` — Inter via `GoogleFont.Provider` deferred (requires `font_certs.xml`).

Shapes: extraSmall 4dp / small 8dp / medium 12dp / large 16dp / extraLarge 24dp.

Cards: `surfaceContainerLowest` background, 1dp `outlineVariant` border, 12dp corner radius, 0dp elevation.

## Dialog pattern

`FormDialog` wraps Material 3 `AlertDialog` with `dismissButton` ("Batal") and `confirmButton` ("Simpan") as the single action row. Feature dialogs pass content via the `content` lambda — they must **not** add a second action row inside the content block.

## Known gaps

| Gap | Status |
|-----|--------|
| Inter font not loaded | `FontFamily.SansSerif` placeholder — deferred |
| Pull-to-refresh | M11 — implemented on Today, Tasks, Routines via `PullToRefreshBox` |
| Swipe between tabs | Deferred to M12 — TodayScreen horizontal scroll conflict |
| Long-press timebox/focus | Deferred to M12 — requires nav args for pre-selected item |
| Notes screen | Notes searchable via SearchScreen + NoteDetailSheet, but no standalone list/edit screen |
| Finance screen | Placeholder — not yet implemented |
