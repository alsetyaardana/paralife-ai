# Current State - M5 Projects, Tasks & Activities

**Milestone:** M5 Projects, Tasks & Activities
**Date closed:** 2026-06-29
**Branch:** `feature/android-tasks`
**Worktree:** `C:\Users\Admin\Documents\Paralife Android Worktree\`

## Build status

| Check | Result |
|-------|--------|
| Android build | PASS - `.\gradlew.bat assembleDebug test` |
| Android unit tests | PASS |
| Backend tests | PASS - 24/24 |
| Physical device | PASS - Infinix `9526213000005181` via ADB |
| Existing web compatibility | PASS - `/api/bootstrap` and dashboard read updated task/activity data |

## M5 implemented

- [Confirmed] Android Projects screen loads real projects from the backend.
- [Confirmed] Work / Personal module filter and status filter are available.
- [Confirmed] Project progress, deadline, status, and detail navigation are shown.
- [Confirmed] Project detail separates active, overdue, and completed tasks.
- [Confirmed] Task create, edit, status update, deadline, quadrant, progress, timebox metadata, and delete confirmation are implemented.
- [Confirmed] Standalone activities are listed separately from tasks and have create/edit forms.
- [Confirmed] M5 form usability pass improved Task and Activity forms with clearer labels, required title errors, number input for progress, Material3 date picker, dropdown selectors, scrollable content, and inline Save / Cancel actions.
- [Confirmed] Loading, empty, network error, validation error, save failure, refresh after mutation, and session-expired handling use the existing auth stack.
- [Confirmed] API DTOs remain separate from UI models.
- [Confirmed] Stitch Tactical Calm styling and the existing bottom navigation are preserved.
- [Confirmed] Finance remains a placeholder.

## M5 API delta

The Android client reuses existing project/task/activity mutation routes:

- `GET /api/workspace/projects`
- `GET /api/workspace/tasks`
- `POST /api/tasks`
- `PUT /api/tasks/{id}`
- `DELETE /api/tasks/{id}`
- `POST /api/activities`
- `PUT /api/activities/{id}`

One Android-facing read route was added:

- `GET /api/workspace/activities`

Backward-compatible schema additions:

- `tasks.deadline`
- `activities.deadline`

`/api/bootstrap` and legacy web routes remain compatible.

## Verification

- Android build and unit tests pass.
- Backend tests pass: 24/24.
- Physical device verification used isolated local backend/database, ADB reverse, and debug APK install.
- Confirmed project list loads.
- Confirmed project detail loads.
- Confirmed task create, edit, and status update from Android.
- Confirmed standalone activities render separately from tasks.
- Confirmed invalid blank activity input did not create a row.
- Confirmed Material3 date picker opens on the physical device without being clipped.
- Confirmed activity create from the physical UI after assigning the default workspace category from `/api/bootstrap`.
- Confirmed activity edit from the physical UI; edited title appeared in Android and `/api/bootstrap`.
- Confirmed task delete cancel from the physical UI; confirmation dialog closed and the task remained.
- Confirmed task delete confirm from the physical UI; task disappeared after refresh and was absent from `/api/bootstrap`.
- Confirmed session expiry by deleting `auth_sessions`; refresh returned to Login.
- Confirmed no crash on empty/missing data paths covered by null-safe DTO mapping and screen states.
- Confirmed web dashboard and `/api/bootstrap` remain functional and can see updated task/activity data.

## Remaining risks

1. **Time input remains text-based** - deadline uses a date picker; timebox start/end remain `HH:MM` text inputs and are deferred for M6 polish.
2. **Inter font not loaded** - `FontFamily.SansSerif` placeholder remains from earlier milestones.

## Next milestone

M6 can build the next approved Android milestone. Do not start Planner, Focus, Finance, Quick Capture, bulk edit, or drag reorder from M5.
