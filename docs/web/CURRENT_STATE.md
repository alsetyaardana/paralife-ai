# Web Client — Current State

Last updated: 2026-06-30
Branch: feature/web-redesign-prep
Status: **React 18 + Vite 5 + TypeScript — Finance module complete (M17) — Legacy import complete (M18)**

---

## 1. Framework & Language

The Web client is a standalone React SPA under `web/`, served by a Vite dev server in development and built into `source/app/static/web-app/` for production.

| Item | Value |
|---|---|
| Language | TypeScript (strict, `noUnusedLocals: true`, `jsx: "react-jsx"`) |
| Framework | React 18 |
| Build tool | Vite 5 |
| Router | React Router v6 (nested routes) |
| Styling | CSS Modules + CSS custom properties |
| HTTP client | Browser `fetch()` via typed `apiFetch` wrapper (`web/src/api/client.ts`) |
| Backend | FastAPI (Python 3.14 local dev / 3.13.14 production), SQLAlchemy, SQLite |
| Icons | Lucide React |
| Testing | Vitest + @testing-library/react (jsdom) |
| Dev server | `npm run dev` on port 5173; `/api`, `/login`, `/logout` proxied to `localhost:8000` |

---

## 2. Auth Flow

- Bootstrap: `GET /api/bootstrap` → returns `{ csrf_token, user, settings }` on auth success, 401 when not logged in
- Session: `SessionContext` (`web/src/session/SessionContext.tsx`) — status: `loading | authenticated | unauthorized | error`
- Unauthorized → `window.location.href = '/login'` (proxied to FastAPI login page)
- CSRF: token from bootstrap, injected as `X-CSRF-Token` header on all mutating requests
- Cookies: httpOnly, `credentials: 'include'` on all fetches

---

## 3. Routing

Entry: `web/src/App.tsx`

```
/app                       → Dashboard
/app/workspace             → Placeholder
/app/ardspace              → Placeholder
/app/finance               → FinanceOverview
/app/finance/accounts      → AccountList
/app/finance/accounts/:id  → AccountDetail
/app/finance/transactions  → TransactionList
/app/finance/transactions/:id → TransactionDetail
/app/finance/reimbursements → ReimbursementList
/app/finance/categories    → CategoryList
/app/finance/import        → ImportPage
/app/finance/import/history → ImportHistoryList
/app/finance/import/history/:id → ImportBatchDetail
/app/finance/reports       → ReportsPlaceholder
*                          → redirect to /app
```

---

## 4. API Layer

All API clients in `web/src/api/`:

| File | Coverage |
|---|---|
| `client.ts` | `apiFetch`, `apiGet/Post/Put/Patch/Delete`, `ApiError`, `UnauthorizedError` |
| `bootstrap.ts` | `fetchBootstrap` |
| `finance.ts` | `financeAccounts`, `financeTransactions`, `financeCategories`, `financeSummary`, `financeImport` |

Pagination response shape: `{ items, total, page, page_size, total_pages }`.

---

## 5. Finance Module (M16 + M17 — Complete)

### Backend (M16)
- 19 endpoints under `/api/ardfinance/`
- Accounts, Transactions, Categories, Summary, Reimbursements, Import (CSV/XLSX preview + commit)
- Transfer: `POST /api/ardfinance/transactions` with `transfer_to_account_id` creates two linked rows atomically
- `Transaction.linked_transaction: LinkedTransactionSummary | null` — contains paired row's account name

### Frontend (M17)
- Full Finance SPA: Overview, Accounts, Transactions, Reimbursements, Categories, Import, Import History
- `FinanceLayout` with sidebar navigation
- Real-time data from API (no fixture data)
- Transfer UI: 3-mode TransactionForm (Pengeluaran / Pemasukan / Transfer)

### M17 Correction Pass (2026-06-30)
Transfer presentation fixed:
- Transfer rows show **"Transfer Masuk" / "Transfer Keluar"** (neutral badge) instead of Pemasukan/Pengeluaran
- Account column shows **"BCA → SEABANK"** route via `linked_transaction.account_name`
- `TransactionDetail` shows "Akun Asal" / "Akun Tujuan" for transfer rows; linked transaction is navigable
- Logic centralized in `financeUtils.tsx`: `TransferBadge`, `TransferAccountRoute`, updated `DirectionBadge`

---

## 6. Component Library

Under `web/src/components/`:

| Component | Notes |
|---|---|
| `Badge` | colors: success / danger / warning / info / default |
| `Button` | variants: primary / secondary / danger / ghost |
| `Input` | labeled input |
| `Select` | labeled select |
| `Table` | generic keyed table with column config |
| `Drawer` | slide-in panel |
| `Toast` + `ToastProvider` | notification system |
| `EmptyState` | empty list placeholder |
| `ErrorState` | error + retry |
| `Skeleton` | loading placeholder rows |

---

## 7. Data Hooks

`web/src/hooks/useApiData.ts`:
- Returns `[state, reload]`
- State: `{ status: 'loading' } | { status: 'ok', data: T } | { status: 'error', message: string }`
- AbortController on dependency change; cleanup on unmount

---

## 8. Test Coverage

27 frontend tests passing (Vitest):

| File | Tests |
|---|---|
| `FinanceOverview.test.tsx` | 5 — summary labels, account name, transfer badge, account route, outstanding banner |
| `TransactionList.test.tsx` | 8 — description, count, empty state, drawer, transfer badges, account route, normal expense |
| `ReimbursementList.test.tsx` | 3 — render, outstanding, settle button |
| `finance.test.ts` | 11 — API client type checks |

---

## 9. Build

```powershell
# Dev
npm run dev -- --host   # port 5173, proxy /api to localhost:8000

# Production build
npm run build           # outputs to ../source/app/static/web-app/
```

---

## 10. Known Limitations

1. **Finance only** — other modules (Workspace, Ardspace, Ardnotes, etc.) are Placeholder stubs.
2. **No import XLSX preview** — ImportPage uses file upload with CSV/XLSX but preview is via JSON payload; `previewFile` sends FormData.
3. **No offline/PWA support.**
4. **FastAPI `asyncio.iscoroutinefunction` deprecation** — Python 3.14 emits DeprecationWarning from FastAPI 0.115.12 internals; no runtime impact; requires FastAPI upgrade before Python 3.16.
5. **Transfer row merging not implemented** — both sides of a transfer appear as separate rows. Deferred.
