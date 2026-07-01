# Architecture Decisions

Decisions recorded here are owner-approved and binding for all future agents.
Claims are marked: **[Confirmed]** / **[Proposed]** / **[Not Yet Verified]**

---

## Android client

**[Confirmed] Native Kotlin + Jetpack Compose**
No WebView, no React Native, no Flutter. The Android client is a native Compose app.

**[Confirmed] Single-activity architecture**
One `MainActivity`, Compose `NavHost` handles all screen transitions.

---

## Navigation

**[Confirmed] Bottom navigation with five tabs**

| Tab | Label | Domain |
|-----|-------|--------|
| 1 | Today | Command Day — daily schedule |
| 2 | Capture | Quick Capture + AI Capture |
| 3 | Tasks | Projects + Tasks (quadrant) |
| 4 | Finance | Ardfinance |
| 5 | More | Search, Focus Timer, Routines, Planner, Settings |

Label text in English (matching Stitch HTML). Screen content in Indonesian (matching Stitch mockups).

---

## Authentication

**[Confirmed] Cookie session + CSRF for Android MVP**
Android will reuse the existing `paralife_ai_session` cookie (HttpOnly, 14-day TTL) via `OkHttp CookieJar`. CSRF token is obtained from `/api/bootstrap` and sent as `X-CSRF-Token` header on all mutating requests. No new auth mechanism will be introduced for MVP.

Implementation deferred to M2.

---

## Backend environment selection (Milestone A — Production Backend)

**[Confirmed] Product flavors, not a single BuildConfig constant**
`app/build.gradle.kts` defines a `local` / `production` flavor dimension (`environment`), each supplying `BuildConfig.BASE_URL` and `BuildConfig.FLAVOR`. Variants: `localDebug`, `localRelease`, `productionDebug`, `productionRelease`. `local` carries an `applicationIdSuffix = ".local"` so a local-pointing build can be installed side-by-side with a production-pointing build without overwriting it.

`NetworkModule.kt` reads `BuildConfig.BASE_URL` — no environment URL is hardcoded in application code. This was chosen over a single mutable constant so the production URL (`https://hub.alindra.my.id/`) and local URL (`http://127.0.0.1:8380/`) are both compiled, real, testable values per variant, rather than a value someone could forget to flip before a release build.

**[Confirmed] Cleartext exception is debug-only**
`src/main/res/xml/network_security_config.xml` sets `cleartextTrafficPermitted="false"` with no exceptions — this applies to every non-debug build, including `productionRelease` and `productionDebug`. `src/debug/res/xml/network_security_config.xml` overrides it with a `127.0.0.1`-only cleartext exception for local dev via `adb reverse`. Production traffic is HTTPS-only with no cleartext exception at any build type.

**[Confirmed] Request/response logging is gated and header-redacted**
`HttpLoggingInterceptor` logs `Level.BODY` only when `BuildConfig.DEBUG` is true, else `Level.NONE`. `Cookie`, `Set-Cookie`, `X-CSRF-Token`, and `Authorization` headers are redacted unconditionally (even in debug), since request bodies also carry the login password in plaintext — this keeps logcat clean of session/credential material regardless of build type.

---

## Finance domain (Milestone B — Finance Integration)

**[Confirmed] Amount is unsigned Long; sign lives in `direction`**
The backend's `Transaction.amount` is always a positive whole-rupiah integer — sign is never encoded in the amount, only in `direction` (`"income"`/`"expense"`). Android mirrors this exactly: `FinanceTransaction.amountRupiah: Long` is always the unsigned magnitude, with a derived `signedAmountRupiah` computed only for display. No `Float`/`Double` appears anywhere in the Finance money path — `formatRupiah`/`formatSignedRupiah` use `DecimalFormat` over `Long`.

**[Confirmed] No dedicated "today" or Android-specific Finance endpoint**
The backend only exposes generic `transactions/` (with `date_from`/`date_to`/pagination) and `summary/` (month totals, no transaction count). "Today transactions" is implemented as `transactions/?date_from=today&date_to=today` using Asia/Jakarta `LocalDate.now()` (matching `RoutinesViewModel`/`PlannerViewModel`'s existing convention), and the monthly transaction count is a second lightweight `page_size=1` call read for its `total` pagination field — not a full-month fetch. If that second call fails, the summary still succeeds with `transactionCount = null`.

**[Confirmed] `FinanceRepository` is `open` for instrumented-test mocking**
Every other repository in this codebase is a final class (Kotlin default). `FinanceRepository` and its public suspend functions were marked `open` specifically so Mockito's standard (non-inline) subclass mock maker can create a test double in `FinanceScreenTest` — Mockito's inline mock maker does not reliably initialize on Android (`Could not initialize plugin: interface org.mockito.plugins.MockMaker`), and per Owner instruction no emulator is used to iterate on that further. This is a narrow, intentional deviation from the codebase's final-by-default convention, scoped to one class.

**[Confirmed] Quick Expense only creates `direction="expense"`, `purpose="personal"`**
Income entry, transfers (`purpose="transfer"`, requires `transfer_to_account_id`), and reimbursement settlement are all supported by the backend but are explicitly out of scope for Milestone B (non-goals: "Transfer workflow unless explicitly supported and required"). `CreateExpenseRequest`/`CreateExpenseApiRequest` hardcode `direction`/`purpose`/`status` to the expense/personal/settled defaults — extending to other transaction types is future work, not a Milestone B gap to silently work around.

---

## Data storage

**[Confirmed] SQLite retained on backend**
No migration to PostgreSQL or other database. SQLite with WAL mode to be enabled in M2.

**[Confirmed] UTC storage, WIB display**
All datetimes stored as naive UTC in the database. WIB (Asia/Jakarta, UTC+7) is applied in Android business logic for display and user-facing date defaults. The existing `utcnow()` helper on the backend is kept as-is.

---

## Finance domain

**[Confirmed] Finance (Ardfinance) is a separate domain**
Ardfinance has its own table prefix (`fin_accounts`, `fin_categories`, `fin_transactions`, `fin_budgets`), its own API router (`/api/finance/*`), and its own Android feature package (`feature/finance`).

**[Confirmed] Optional cross-domain reference**
A finance transaction may optionally reference a `related_project_id` from the workspace domain. This is a soft link — Ardfinance does not depend on workspace tables structurally.

**[Proposed] Quick Expense as MVP Finance entry point**
The first Finance screen interaction will be adding a transaction (Quick Expense). Full account/budget management is post-MVP.

---

## Focus Timer

**[Confirmed] Timer state is local during session**
The Focus Timer runs in local Android state (no polling, no server-side countdown). The timer value is not persisted to the backend while running.

**[Confirmed] Completed sessions saved to backend**
When the user completes or stops a focus session, the session record is saved to the backend. Interrupted app kills will lose the in-progress session — this is accepted behavior for MVP.

**[Proposed] FocusSession history screen**
A history view for past focus sessions will be added. Not in M1 scope. Design reference: `design/stitch/android/detail_fokus_paralife/`.

---

## Web vs Android roles

**[Confirmed] Web is the full-management client**
The web app (`backend/`) handles all complex management operations: project creation, note editing, AI planning, playbooks, area management, settings. The web app is not being deprecated.

**[Confirmed] Android is the daily-execution client**
Android is optimised for speed-of-use: today's view, quick capture, Quick Expense, Focus Timer, routine check-in. Features requiring complex forms or bulk editing remain web-only in MVP.

---

## Design system

**[Confirmed] Stitch "Tactical Calm" as the Android design system**
All visual tokens (color, typography, spacing, shape) come from `design/stitch/android/tactical_calm/DESIGN.md`. The web app uses a different palette (blue/green accent) — this divergence is intentional.

**[Proposed] Inter font via Google Fonts**
Inter is specified in Stitch. Currently using `FontFamily.SansSerif` as a placeholder. Will be wired up via `GoogleFont.Provider` once `font_certs.xml` is added. Not a blocking gap for M2.
