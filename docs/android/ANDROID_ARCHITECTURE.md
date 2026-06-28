# Android Architecture

**Status: M1 Foundation — [Confirmed]**

## Stack

| Layer | Choice | Rationale |
|-------|--------|-----------|
| Language | Kotlin | Single language, full Jetpack support |
| UI | Jetpack Compose + Material 3 | Native declarative UI; no WebView |
| Navigation | Navigation Compose 2.8.5 | Single-activity, type-safe routes |
| DI | Hilt 2.52 | Standard Android DI; KSP codegen |
| Network | Retrofit 2.11.0 + OkHttp 4.12.0 | Prepared, not connected (M2) |
| State | Coroutines + StateFlow | Lifecycle-aware reactive state |
| Build | AGP 8.7.3 / Gradle 8.11.1 / KSP 2.0.21-1.0.28 | |

**[Confirmed]** Single-activity architecture. No WebView. No HTML bridging.

## Package structure

```
com.paralife.ai
├── core/
│   ├── designsystem/          # Design tokens: Color, Theme, Type, Shape
│   │   └── component/         # Shared UI: AppTopBar, BottomNav, PrimaryButton,
│   │                          #   SectionHeader, BasicCard, LoadingPlaceholder, EmptyPlaceholder
│   ├── navigation/            # NavGraph (Scaffold + NavHost), TopLevelDestination enum
│   └── network/               # NetworkModule Hilt placeholder (empty, M2)
└── feature/
    ├── today/                 # Command Day — daily schedule, routines, timeboxes
    ├── capture/               # Quick Capture + AI Capture
    ├── tasks/                 # Projects + Tasks (quadrant view)
    ├── finance/               # Ardfinance — Quick Expense, transaction list
    └── more/                  # Search, Focus Timer, Routines, Daily Planner, Settings
```

Each feature package will own its ViewModel, UI state, and API service when implemented.

## Navigation

Bottom navigation bar with five top-level destinations. State is saved and restored on tab switch.

| Tab | Route | Icon (filled/outlined) | Stitch screen |
|-----|-------|------------------------|---------------|
| Today | `today` | CalendarToday | hari_ini_paralife |
| Capture | `capture` | AddCircle / AddCircleOutline | tangkap_cepat_paralife |
| Tasks | `tasks` | CheckCircle / CheckCircleOutline | tugas_paralife |
| Finance | `finance` | Payments | keuangan_paralife |
| More | `more` | MoreHoriz | lainnya_paralife |

Active indicator color: `secondaryContainer` (#d5e0f7). Active icon/label: `onSecondaryContainer` (#586377).

## Design system

Design system: **Stitch "Tactical Calm"**. Source: `design/stitch/android/tactical_calm/DESIGN.md`.

All 38 Material 3 color roles are mapped verbatim from Stitch. Key values:

| Role | Light | Dark (derived) |
|------|-------|---------------|
| primary | #041627 (Deep Navy) | #B7C8DE |
| surface | #F7FAFC | #101416 |
| surfaceContainerLowest | #FFFFFF (card bg) | #0C1012 |
| outlineVariant | #C4C6CD (card border) | #44474C |
| secondaryContainer | #D5E0F7 (nav active) | #3C475A |

Typography: Inter type scale (32/24/20/18/16/14/12sp). Font currently served by `FontFamily.SansSerif` — see Known Gaps.

Shapes: extraSmall 4dp / small 8dp / medium 12dp / large 16dp / extraLarge 24dp.

Cards: `surfaceContainerLowest` background, 1dp `outlineVariant` border, 12dp radius, 0dp elevation. Matches Stitch "bento-card" exactly.

## Backend integration status

**[Not Connected — M2 scope]**

The backend is FastAPI/Python at `10.10.4.200:8380` (internal, Cloudflare Tunnel).

Planned for M2:
- Cookie session auth via `OkHttp CookieJar` (reuse existing `paralife_ai_session` cookie)
- CSRF token from `/api/bootstrap` → `X-CSRF-Token` header on mutations
- Domain-scoped endpoints (no second monolithic bootstrap for Android)
- UTC storage, WIB (Asia/Jakarta) business logic for date display
- WAL mode enable on backend SQLite

`core/network/NetworkModule.kt` is a Hilt placeholder — no Retrofit instance yet.
