# Shared API Stabilization — M11

> Historical milestone record. For current contracts inspect source, `docs/android/CURRENT_STATE.md`, and current API docs.

**Date:** 2026-06-29
**Branch:** `feature/android-stabilization`

This document records the Android-facing API contract, known debt, and stabilization decisions
made before Web Redesign and Ardfinance Core development begins.

---

## Auth contract

| Item | Detail |
|------|--------|
| Session cookie | `paralife_ai_session` — HttpOnly, set by `POST /api/login`, destroyed by `POST /api/logout` |
| CSRF token | Returned by `POST /api/login` and `GET /api/bootstrap`. Required header: `X-CSRF-Token` on all mutating requests (POST/PATCH/DELETE). GET endpoints are exempt. |
| Session check | App startup calls `GET /api/bootstrap`. 401 → unauthenticated state. |
| Session expiry | `UnauthorizedInterceptor` catches 401 from any non-login endpoint → clears session, redirects to Login. |
| Cookie storage | `PersistentCookieJar` (SharedPreferences-backed) survives force-stop. |
| CSRF storage | `CsrfStore` (in-memory singleton) cleared on logout/expiry. |

**No JWT. No bearer token. No refresh token.** Session cookie is the only auth mechanism.
Web client uses the same cookie session (shared domain, shared backend).

---

## Error shape

Android-facing API errors use two shapes:

### FastAPI validation errors (422)
```json
{"detail": [{"loc": [...], "msg": "...", "type": "..."}]}
```

### Application errors (4xx)
```json
{"detail": {"error": {"code": "ERROR_CODE", "message": "Human-readable message"}}}
```

**Debt:** Not all endpoints use the `{"detail": {"error": {...}}}` shape consistently.
Some return plain `{"detail": "string"}` (FastAPI default). Android currently parses errors
generically (`response.errorBody()?.string()`). This is sufficient for MVP but should be
standardized before Web Redesign adds error handling UI.

---

## Timezone

- Backend timestamps: UTC (SQLite stores as UTC strings).
- Business date logic: Asia/Jakarta (WIB). `app.core.dates` provides helpers.
- Android derives "today" via `LocalDate.now(ZoneId.of("Asia/Jakarta"))`.
- `/api/command-day` uses WIB business date for "today" context.
- Routine `last_done_date` and check-in dates are `YYYY-MM-DD` in WIB.

**Contract:** All date strings exchanged between Android and backend are `YYYY-MM-DD` in WIB.
All timestamp fields are ISO-8601 UTC. This is consistent across M1–M11.

---

## Ownership / access control

All data returned by the API belongs to the authenticated user (session-based).
No multi-user or sharing model exists. No owner_id filtering is needed on the client.

**Debt:** Backend doesn't enforce row-level ownership checks on some endpoints — it relies on
the session being single-user. Before any multi-user or team feature, ownership enforcement
must be added server-side.

---

## Endpoint inventory (Android-facing)

### Auth
| Endpoint | Method | Auth | CSRF | Description |
|----------|--------|------|------|-------------|
| `/api/login` | POST | none | no | JSON login, sets cookie, returns `{csrf_token, user}` |
| `/api/logout` | POST | cookie | yes | Destroys session, deletes cookie |
| `/api/bootstrap` | GET | cookie | no | Session check, returns user + CSRF token + category defaults |

### Today / Command Day
| Endpoint | Method | Auth | CSRF | Description |
|----------|--------|------|------|-------------|
| `/api/command-day` | GET | cookie | no | WIB today's timeboxes, overdue, routines |

### Tasks / Projects / Activities
| Endpoint | Method | Auth | CSRF | Description |
|----------|--------|------|------|-------------|
| `/api/workspace/projects` | GET | cookie | no | Project list with tasks |
| `/api/workspace/tasks` | GET | cookie | no | All workspace tasks |
| `/api/workspace/tasks` | POST | cookie | yes | Create task |
| `/api/workspace/tasks/{id}` | PATCH | cookie | yes | Update task |
| `/api/workspace/tasks/{id}` | DELETE | cookie | yes | Delete task |
| `/api/workspace/activities` | GET | cookie | no | Standalone activity list |
| `/api/workspace/activities` | POST | cookie | yes | Create activity |
| `/api/workspace/activities/{id}` | PATCH | cookie | yes | Update activity |

### Planner / Timebox
| Endpoint | Method | Auth | CSRF | Description |
|----------|--------|------|------|-------------|
| `/api/timeboxes` | GET | cookie | no | Scheduled items for `?date=YYYY-MM-DD` |
| `/api/timeboxes/{entity_type}/{item_id}` | PATCH | cookie | yes | Update/clear timebox fields |

### Routines
| Endpoint | Method | Auth | CSRF | Description |
|----------|--------|------|------|-------------|
| `/api/ardspace/areas` | GET | cookie | no | Ardspace area list |
| `/api/ardspace/routines` | GET | cookie | no | Ardspace routine list |
| `/api/routines/{id}/logs` | GET | cookie | no | Last 30 check-in logs |
| `/api/routines/{id}/complete` | POST | cookie | yes | Upsert check-in for a date (idempotent) |
| `/api/routines/{id}/complete` | DELETE | cookie | yes | Remove check-in for a date |

### Focus
| Endpoint | Method | Auth | CSRF | Description |
|----------|--------|------|------|-------------|
| `/api/focus/sessions` | POST | cookie | yes | Save completed focus session |
| `/api/focus/sessions` | GET | cookie | no | List last 20 focus sessions |

### Capture / AI
| Endpoint | Method | Auth | CSRF | Description |
|----------|--------|------|------|-------------|
| `/api/ai/capture` | POST | cookie | yes | Parse free text → draft items |
| `/api/ai/apply` | POST | cookie | yes | Save list of draft items to DB |
| `/api/ai/settings` | GET | cookie | no | Check AI provider configuration |

### Search
| Endpoint | Method | Auth | CSRF | Description |
|----------|--------|------|------|-------------|
| `/api/search` | GET | cookie | no | Cross-entity search (Project/Task/Activity/Routine/Note) |

---

## Known API debt

| Debt | Impact | Priority |
|------|--------|----------|
| Error shape inconsistency: some endpoints return `{"detail": "string"}` instead of `{"detail": {"error": {...}}}` | Low — Android shows generic error messages | Before Web Redesign UI error handling |
| No pagination on list endpoints | Low for MVP (data sets are small per user) | Before large dataset users |
| `GET /api/workspace/projects` returns all tasks inline — expensive for large projects | Low now | Before Web Redesign project view |
| `/api/search` returns max 50 results with per-type cap — no cursor/pagination | Acceptable for MVP search | Before production scale |
| No explicit API versioning (`/api/v1/...`) | Risk of breaking web client on API change | Before first breaking change |
| Activity create requires `category_id` for workspace module — client must carry default from `/api/bootstrap` | Android works around this via bootstrap | Formalize as API default or make optional |
| Routine complete/uncomplete is per-day only — no bulk check-in | Acceptable for MVP | Before calendar-style routine view |

---

## Business logic shared between Android and Web

The following business logic lives exclusively in the backend (shared, not locked to Android):

- **Overdue detection:** Tasks/Activities with `deadline < today` and `status != done` — computed server-side in `/api/command-day`
- **Routine isDoneToday:** `last_done_date == today (WIB)` — computed server-side from check-in logs
- **Progress calculation:** `sum(task.progress) / count(tasks)` per project — computed server-side
- **Timebox validation:** `timebox_end > timebox_start` — enforced server-side in `TimeboxPatchIn`
- **AI key encryption:** `AISettings.deepseek_api_key` encrypted with `APP_SECRET_KEY` — never exposed to client
- **Category defaults:** Default `category_id` per module returned in `/api/bootstrap` — Android uses for new activities

---

## Web Redesign readiness

Before Web Redesign starts, the following API contracts are stable and safe to build against:

- `GET /api/bootstrap` — stable, backward-compatible since M1
- All auth endpoints — stable
- All read endpoints (GET) — stable shape, may add optional fields
- Mutating endpoints — stable; CSRF required on all

**Do not:**
- Add Finance endpoints to this branch (deferred to Ardfinance Core)
- Change response shapes in ways that break the existing web `/` dashboard
- Remove or rename any existing field without explicit migration plan

---

## Ardfinance Core readiness

The Finance tab is a placeholder. No Finance API endpoints exist.
When Ardfinance Core starts, new endpoints should follow the same patterns:
- Cookie auth, CSRF on mutations, same error shape
- No new auth mechanism
- Finance data isolated from workspace/ardspace modules
