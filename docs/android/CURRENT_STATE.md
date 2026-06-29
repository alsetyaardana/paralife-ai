# Current State - M9 Quick Capture & AI

**Milestone:** M9 Quick Capture & AI
**Date:** 2026-06-29
**Branch:** `feature/android-capture`
**Worktree:** `C:\Users\Admin\Documents\Paralife Android Worktree\`

## Build status

| Check | Result |
|-------|--------|
| Android build | PASS - `.\gradlew.bat assembleDebug` |
| Android unit tests | PASS - `.\gradlew.bat testDebugUnitTest` |
| Backend tests | PASS - 78/78 (61 existing + 17 new) |
| Physical device | PASS - Infinix `9526213000005181` via ADB, Owner validated |
| Existing web compatibility | PASS - `/api/bootstrap` and legacy routes unaffected |

## M9 implemented

- [Confirmed] Capture tab (bottom nav) replaced placeholder with full Quick Capture UI.
- [Confirmed] Module selector on Idle: Workspace / Ardspace FilterChips.
- [Confirmed] Free-text input (multiline OutlinedTextField, 8 lines).
- [Confirmed] "Parse dengan AI" calls `POST /api/ai/capture` — results shown as Review state.
- [Confirmed] "Buat Draft Manual" creates single "note" draft without AI.
- [Confirmed] Review state: summary card (summary, confidence, AI questions), editable DraftItemCards.
- [Confirmed] Each DraftItemCard: entity type chip (tappable to cycle activity → note → task → activity), title field, notes/content field, delete button.
- [Confirmed] Task without project_id shows helper text "akan disimpan sebagai Aktivitas".
- [Confirmed] "Simpan Semua (N)" calls `POST /api/ai/apply` — saves all items in one request.
- [Confirmed] `hasSaved` flag prevents duplicate POST on double-tap.
- [Confirmed] Saving state: ParalifLoadingPlaceholder shown while POST is in flight.
- [Confirmed] Done state: checkmark + saved item list + "Capture Lagi" button.
- [Confirmed] ParseError state: error message + "Coba Lagi" + "Buat Draft Manual" + "Kembali".
- [Confirmed] SaveError state: error message + "Coba Lagi" + "Batal".
- [Confirmed] AI not configured → 409 from server → ParseError with "AI belum dikonfigurasi di server. Gunakan draft manual."
- [Confirmed] AI timeout → 504 from server → ParseError with retry option.
- [Confirmed] Session expired: `UnauthorizedInterceptor` redirects to Login on 401.
- [Confirmed] No secret stored on Android — AI keys encrypted on server in `AISettings`.
- [Confirmed] No regression on Auth, Today, Tasks, Planner, Routines, Focus screens.

## M9 API delta

No new backend endpoints. Uses existing:

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/ai/capture` | POST | CSRF | Parse free text → draft items |
| `/api/ai/apply` | POST | CSRF | Save list of items (task/activity/note) |
| `/api/ai/settings` | GET | cookie | Check AI provider configuration |

New Android network models in `core/network/ApiModels.kt`:
- `AiCaptureRequest`, `AiCapturedItemDto`, `AiCaptureResponse`
- `AiApplyItemPayload`, `AiApplyRequest`, `AiApplySavedItemDto`, `AiApplyResponse`
- `AiSettingsResponse`

New backend tests in `source/tests/test_capture.py`: 17 tests covering auth guards, CSRF guards, validation (empty text, missing text, invalid module), AI-not-configured 409, apply (activity with category, note, ardspace activity, multiple items, empty items), invalid entity type rejection, and bootstrap regression.

## Owner physical validation (PASS — 2026-06-29)

- [Confirmed] AI parse — free text parsed correctly to draft items
- [Confirmed] Review/edit draft — title and notes fields editable per item
- [Confirmed] Type switching — chip tap cycles entity type correctly
- [Confirmed] Manual fallback — "Buat Draft Manual" creates note draft without AI
- [Confirmed] Save tanpa duplicate — hasSaved flag prevents double-tap duplicate POST
- [Confirmed] Hasil muncul di Tasks/Activities — item tersimpan di backend, muncul setelah refresh
- [Confirmed] Note tersimpan dan dapat diakses via backend (Notes screen belum ada di Android)
- [Confirmed] Session-expired handling — UnauthorizedInterceptor redirect ke Login pada 401

## Bugfix during validation

- **Tasks screen tidak refresh setelah Capture save** — root cause: `TasksViewModel.init { refresh() }` hanya jalan sekali; `restoreState = true` di NavGraph mempertahankan ViewModel sehingga data lama ditampilkan saat kembali ke tab. Fix: `LaunchedEffect(Unit) { viewModel.refresh() }` di `TasksScreen` agar reload tiap kali tab di-enter. Commit: `c599a77`.
- **AI parse 409 padahal key terkonfigurasi** — root cause: `APP_SECRET_KEY` di `.env` Android worktree (`test_secret_key_for_local_dev_only_32chars`) berbeda dari production key yang dipakai saat enkripsi DeepSeek key di DB. Fix: ganti ke production `APP_SECRET_KEY` di `.env` worktree (gitignored).

## Remaining risks

1. **Inter font not loaded** - `FontFamily.SansSerif` placeholder remains.
2. **AI provider not configured** - if owner's `AISettings` has no key set, capture shows ParseError → manual fallback. This is expected behavior.
3. **30s readTimeout** in OkHttp — AI calls may hit timeout on slow providers. ParseError + retry handles this.
4. **Workspace activity category_id** — AI parse fills `category_id` from server's default; manual drafts default to "note" type to avoid this constraint.

## Next milestone

M10 can build the next approved Android milestone. Do not merge `feature/android-capture` to `main` without explicit instruction.

Notes list/view screen belum diimplementasi — notes tersimpan di backend tetapi belum ada UI Android untuk melihat atau mengelolanya.
