# Current State - M11 Android MVP & Shared API Stabilization

**Milestone:** M11 Android MVP & Shared API Stabilization
**Date:** 2026-06-29
**Branch:** `feature/android-stabilization`
**Worktree:** `C:\Users\Admin\Documents\Paralife Android Worktree\`

## Build status

| Check | Result |
|-------|--------|
| Android build | PASS - `.\gradlew.bat assembleDebug` |
| Android unit tests | PASS - `.\gradlew.bat testDebugUnitTest` |
| Backend tests | PASS - 93/93 (unchanged from M10) |
| Physical device | PASS - Infinix `9526213000005181` via ADB, Owner validated 2026-06-29 |
| Existing web compatibility | PASS — no backend changes |

## M11 implemented

### UX Gestures — Pull-to-refresh
- [Confirmed] `PullToRefreshBox` (Material3 `@ExperimentalMaterial3Api`) on Today screen
- [Confirmed] `PullToRefreshBox` on Tasks screen (Content state only; Loading/Error show full-screen states)
- [Confirmed] `PullToRefreshBox` on Routines screen (replaces inline `LinearRefreshingIndicator`)
- [Confirmed] `TasksUiState.Content.isRefreshing` added; `refresh()` sets flag before load, clears after
- [Confirmed] Existing Refresh icon buttons preserved alongside PTR (both work)

### UX Gestures — Long-press quick actions
- **REMOVED** after Owner feedback: long-press popup was inefficient (two-step: popup + click).
- Inline buttons (Edit, Done/Undo, Delete on TaskRow; Edit on ActivityRow) are retained as the
  primary quick-action mechanism.
- `RoutinesViewModel.completeRoutineQuick()` / `uncompleteRoutineQuick()` remain in ViewModel
  (unused by UI currently — deferred for a future direct-action pattern).

### UX Gestures — Swipe between tabs
- **SKIPPED** — `TodayScreen` has horizontal `Row(rememberScrollState())` for routine chips.
  HorizontalPager would conflict with this scroll. Deferred to M12 with a dedicated per-screen
  scroll axis analysis.

### UX Gestures — Swipe-back on detail screens
- **Built-in via Android system gesture** (Android 10+). `popBackStack()` on back button + system
  edge swipe → same result. No code change required. Confirmed working in M7–M10 validation.

### Layout stabilization
- [Confirmed] `RoutinesScreen` TopBar replaced: raw `TopAppBar` → `ParalifTopBar` (design consistency)
- [Confirmed] **Top inset gap fixed**: outer `Scaffold` in `NavGraph.kt` now uses
  `contentWindowInsets = WindowInsets(0)` — prevents double status-bar inset when inner screens
  have their own `TopAppBar` (which already consumes `WindowInsets.statusBars`).
- [Confirmed] `enableEdgeToEdge()` in `MainActivity` + outer `Scaffold` inset handling — correct
- [Confirmed] `ParalifTopBar` handles status bar inset via `TopAppBar` in all screens

### Shared API stabilization
- [Confirmed] `docs/android/API_STABILIZATION.md` created — full endpoint inventory, auth contract,
  error shape, timezone contract, business logic catalog, known debt, Web Redesign readiness

## M11 API delta

No new backend endpoints. No backend changes.

## Android changes

| File | Change |
|------|--------|
| `core/navigation/NavGraph.kt` | `contentWindowInsets = WindowInsets(0)` on outer Scaffold — fixes double inset gap |
| `feature/tasks/TasksViewModel.kt` | Added `isRefreshing` to `Content` state; updated `refresh()` |
| `feature/today/TodayScreen.kt` | `PullToRefreshBox` wrapping content |
| `feature/tasks/TasksScreen.kt` | `PullToRefreshBox` in Content state; long-press reverted (inline buttons only) |
| `feature/routines/RoutinesViewModel.kt` | Added `completeRoutineQuick()` and `uncompleteRoutineQuick()` |
| `feature/routines/RoutinesScreen.kt` | `PullToRefreshBox`; long-press reverted; `ParalifTopBar` |

## Owner physical validation (2026-06-29) — PASS

### Pull-to-refresh
- [PASS] Today: pull down from top → spinner appears → data refreshes
- [PASS] Tasks: pull down from top (in Content state) → spinner → data refreshes
- [PASS] Routines: pull down from top → spinner → data refreshes

### Navigation & layout
- [PASS] Navigation and layout — confirmed safe by Owner
- [PASS] Top inset gap fixed — no excessive spacing between notification bar and TopBar

### Regression
- [PASS] All M1–M10 features unaffected

## Deferred to M12

- Swipe between bottom tabs (horizontal scroll conflict in TodayScreen routine chips)
- Long-press "Timebox" action (requires Planner navigation with pre-selected item via nav args)
- Long-press "Start Focus" action (requires FocusScreen to accept pre-selected item via nav args)
- API versioning (`/api/v1/...`)
- Error shape standardization

## M11 status: Complete

Do not merge `feature/android-stabilization` to `main` without explicit owner approval.
