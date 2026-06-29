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
| Physical device | Pending Owner validation |
| Existing web compatibility | PASS — no backend changes |

## M11 implemented

### UX Gestures — Pull-to-refresh
- [Confirmed] `PullToRefreshBox` (Material3 `@ExperimentalMaterial3Api`) on Today screen
- [Confirmed] `PullToRefreshBox` on Tasks screen (Content state only; Loading/Error show full-screen states)
- [Confirmed] `PullToRefreshBox` on Routines screen (replaces inline `LinearRefreshingIndicator`)
- [Confirmed] `TasksUiState.Content.isRefreshing` added; `refresh()` sets flag before load, clears after
- [Confirmed] Existing Refresh icon buttons preserved alongside PTR (both work)

### UX Gestures — Long-press quick actions
- [Confirmed] **TaskRow long-press** → DropdownMenu with "Edit" and "Tandai Selesai / Aktifkan Kembali"
  - Long-press target: title/meta text area (Column inside card)
  - Existing inline buttons (Edit, Done/Undo, Delete) preserved
  - Delete not in long-press menu (confirmation dialog required)
- [Confirmed] **ActivityRow long-press** → DropdownMenu with "Edit"
  - Existing Edit button preserved
- [Confirmed] **RoutineRow long-press** → DropdownMenu with "Tandai Selesai" or "Batalkan Selesai" (context-aware)
  - Quick complete/uncomplete via `RoutinesViewModel.completeRoutineQuick()` / `uncompleteRoutineQuick()`
  - No sheet required — updates `uiState` directly
- [Confirmed] All long-press menus have `onDismissRequest` on outside tap
- [Confirmed] No destructive action (delete) in any long-press menu

### UX Gestures — Swipe between tabs
- **SKIPPED** — `TodayScreen` has horizontal `Row(rememberScrollState())` for routine chips.
  HorizontalPager would conflict with this scroll. Deferred to M12 with a dedicated per-screen
  scroll axis analysis.

### UX Gestures — Swipe-back on detail screens
- **Built-in via Android system gesture** (Android 10+). `popBackStack()` on back button + system
  edge swipe → same result. No code change required. Confirmed working in M7–M10 validation.

### Layout stabilization
- [Confirmed] `RoutinesScreen` TopBar replaced: raw `TopAppBar` → `ParalifTopBar` (design consistency)
- [Confirmed] `enableEdgeToEdge()` in `MainActivity` + outer `Scaffold` inset handling — correct
- [Confirmed] `ParalifTopBar` handles status bar inset via `TopAppBar` in all screens
- [Confirmed] Non-bottom-nav screens (Planner, Focus, Routines) inside own `Scaffold` — inset
  consumption via outer `Scaffold` + `Modifier.padding(innerPadding)` is correct for BOM 2024.12

### Shared API stabilization
- [Confirmed] `docs/android/API_STABILIZATION.md` created — full endpoint inventory, auth contract,
  error shape, timezone contract, business logic catalog, known debt, Web Redesign readiness

## M11 API delta

No new backend endpoints. No backend changes.

## Android changes

| File | Change |
|------|--------|
| `feature/tasks/TasksViewModel.kt` | Added `isRefreshing` to `Content` state; updated `refresh()` |
| `feature/today/TodayScreen.kt` | `PullToRefreshBox` wrapping content |
| `feature/tasks/TasksScreen.kt` | `PullToRefreshBox` in Content state; long-press on TaskRow and ActivityRow |
| `feature/routines/RoutinesViewModel.kt` | Added `completeRoutineQuick()` and `uncompleteRoutineQuick()` |
| `feature/routines/RoutinesScreen.kt` | `PullToRefreshBox`; long-press on RoutineRow; `ParalifTopBar` |

## Owner physical validation checklist

### Pull-to-refresh
- [ ] Today: pull down from top → spinner appears → data refreshes
- [ ] Tasks: pull down from top (in Content state) → spinner → data refreshes
- [ ] Routines: pull down from top → spinner → data refreshes

### Long-press quick actions
- [ ] Task title area long-press → DropdownMenu with "Edit" and status toggle
- [ ] Tap "Edit" in menu → TaskDialog opens with correct task
- [ ] Tap "Tandai Selesai" / "Aktifkan Kembali" → status updates in list
- [ ] Activity title area long-press → DropdownMenu with "Edit"
- [ ] Routine row long-press → "Tandai Selesai" or "Batalkan Selesai"
- [ ] Routine long-press complete → circle fills immediately in list
- [ ] Routine long-press uncomplete → circle empties immediately in list
- [ ] Long-press dismiss → tap outside menu closes it without action

### Navigation & back stack
- [ ] Swipe-back from Routines → returns to More
- [ ] Swipe-back from Planner → returns to More
- [ ] Swipe-back from Focus → returns to More
- [ ] Swipe-back from Search → returns to previous screen

### Top spacing / layout
- [ ] Today: top bar not obscured by status bar
- [ ] Tasks: top bar not obscured by status bar
- [ ] Routines: top bar style matches other screens (ParalifTopBar)
- [ ] No screen with excessive top padding or content too low

### Gesture conflicts
- [ ] Routines LazyColumn: vertical scroll works alongside PTR pull
- [ ] Tasks list: vertical scroll works alongside PTR pull
- [ ] TaskRow long-press does not interfere with inline buttons (Edit/Done/Delete)

### Performance & regression
- [ ] Today/Tasks/Routines load correctly (M1–M10 regression)
- [ ] Capture (AI parse + save) unaffected
- [ ] Focus session unaffected
- [ ] Planner timebox unaffected
- [ ] Search unaffected
- [ ] More screen, logout unaffected

## Deferred to M12

- Swipe between bottom tabs (horizontal scroll conflict in TodayScreen routine chips)
- Long-press "Timebox" action (requires Planner navigation with pre-selected item via nav args)
- Long-press "Start Focus" action (requires FocusScreen to accept pre-selected item via nav args)
- API versioning (`/api/v1/...`)
- Error shape standardization

## Next milestone

Do not merge `feature/android-stabilization` to `main` without explicit owner approval.
