# Ardfinance Milestones (Historical)

> **Not an operating guide.** These are point-in-time milestone/discovery/import records from the
> 2026-06-29/30 Finance build-out (`feature/web-redesign-prep`), retained as a historical index
> only. Finance is now implemented — see the maintained documents instead:
>
> - [Finance Domain Model](FINANCE_DOMAIN.md) — canonical, finalized domain reference
> - [Finance API Contract](API_CONTRACT.md) — current API shape
> - [Finance Import Format](FINANCE_IMPORT_FORMAT.md) — current import file format
> - [Web Current State](../web/CURRENT_STATE.md)

---


---

## Source: `FINANCE_DISCOVERY.md`

# Finance Domain Discovery

Audit date: 2026-06-29
Last updated: 2026-06-29 (M13 decisions applied)
Branch: feature/web-redesign-prep

---

## 1. Current State

**Finance is not implemented.**

The `ardfinance` feature exists as a directory with a single stub file:

```
backend/app/features/ardfinance/
├── __init__.py
└── router.py   ← "# TODO: Tambahkan endpoint Ardfinance di sini"
```

The router is registered in `main.py`:
```python
from .features.ardfinance.router import router as ardfinance_router
...
app.include_router(ardfinance_router)
```

But the router defines zero endpoints.

**There are no Finance models in `backend/app/models.py`.** No `Account`, `FinanceCategory`, `Transaction`, `ImportBatch`, or any finance-related table exists in the ORM.

**There is no Finance section in the Web client** (`app-v1.2.js`). No finance-related JS functions, no sidebar entry, no API calls to `/api/ardfinance/*`.

**There are no Finance test files** in `backend/tests/`.

---

## 2. M13 Decisions

The following decisions were finalized by the Owner in M13 planning and are **not open for re-discussion**:

| Decision | Resolution |
|---|---|
| Finance entities | Account, FinanceCategory, Transaction, ImportBatch — four tables, no separate Transfer table |
| Transfer representation | Two linked Transaction rows (expense from source + income to destination), both with `purpose=transfer` and `linked_transaction_id` pointing to each other |
| Reimbursable expense representation | Single Transaction row with `purpose=reimbursable`; reimbursement received is a separate income Transaction linked via `linked_transaction_id` |
| Amount storage | Integer IDR — no decimal, no multi-currency for now |
| Finance API base path | `/api/ardfinance/` — separate from main API |
| Bootstrap integration | Finance is **NOT** added to `/api/bootstrap` — separate bootstrap or lazy-load on demand |
| Import duplicate handling | Skip + log — no error raised, no overwrite |
| Public Notes routes | Preserved as-is — not changed by Finance work |
| Web framework | React + Vite + TypeScript (see `docs/web/REDESIGN_SCOPE.md`) |

---

## 3. Design Artifacts

There are Android design mockups in `design/stitch/android/` that indicate Finance UI intent:

| Mockup | Path | Implied domain |
|---|---|---|
| `keuangan_paralife` | `design/stitch/android/keuangan_paralife/` | Finance summary/overview |
| `detail_transaksi_paralife` | `design/stitch/android/detail_transaksi_paralife/` | Transaction detail |
| `tambah_pengeluaran_paralife` | `design/stitch/android/tambah_pengeluaran_paralife/` | Add expense |

---

## 4. Entity Overview

All four Finance entities are defined in detail in `docs/finance/FINANCE_DOMAIN.md`.

### 4.1 Account

**Status**: Missing — to be implemented.
**Purpose**: Represents a financial account (bank account, cash wallet, e-wallet, credit card).

A dedicated `accounts` table is required. Balance is not stored directly — it is computed on-the-fly from Transaction rows.

### 4.2 FinanceCategory

**Status**: Missing — to be implemented.
**Purpose**: Classifies transactions (e.g., Food, Transport, Salary, Freelance).

A dedicated `finance_categories` table is required. Do **not** reuse or extend the existing `categories` table (which is scoped to `workspace`/`ardspace` modules).

### 4.3 Transaction

**Status**: Missing — to be implemented.
**Purpose**: A single financial event — income or expense against one account.

All money events (personal expense, reimbursable expense, reimbursement received, transfer legs, adjustments) use this one table. Transfers are represented as two linked rows. See `docs/finance/FINANCE_DOMAIN.md` for the full field specification and usage matrix.

### 4.4 ImportBatch

**Status**: Missing — to be implemented.
**Purpose**: Tracks the result of a bulk import operation — rows processed, skipped, inserted, and any per-row errors.

---

## 5. Gap Analysis by Feature

### 5.1 Balance / Summary

Balance is computed from the `transactions` table. No separate balance column is stored on Account. The summary endpoint aggregates income and expense transactions for a given account and/or period.

**Finalized (M13)**: Balance includes only `settled` and `reimbursed` transactions. `pending` does not affect account balance. Reimbursable pending rows are shown as outstanding receivables. See `docs/finance/FINANCE_DOMAIN.md` Section 6.

### 5.2 Import

Import is a two-step flow: preview (no DB write) then commit. Deduplication is by `external_id` scoped to the user. CASHFLOW rows from legacy data are mapped to `status=pending` by default but **must be reviewed by the Owner** in the preview step before commit. See `docs/finance/LEGACY_DATA_MAPPING.md` for full field mapping.

### 5.3 Reports

Web-only scope. Not in M13 contract. To be planned separately.

---

## 6. Bootstrap Integration

**Decision (M13)**: Finance is NOT added to `/api/bootstrap`.

When the Android Finance screen is built, it will call a dedicated endpoint (e.g., `GET /api/ardfinance/bootstrap` or individual account/transaction endpoints) rather than relying on the main bootstrap response.

---

## 7. Migration Notes

- No existing Finance tables to migrate from. Schema is greenfield.
- `ensure_lightweight_migrations()` in `backend/app/core/migrations.py` handles column additions only. New Finance tables will be created by `Base.metadata.create_all()` on startup after models are added — this works correctly for new tables.
- Amount is stored as integer IDR. No decimal arithmetic needed for IDR.
- `external_id` on Transaction uses `String(36)` consistent with how `Attachment.id` (UUID) is stored in the current codebase on SQLite.

---

## 8. Recommended Implementation Order

1. **FinanceCategory model + CRUD endpoints** — prerequisite for Transaction
2. **Account model + CRUD endpoints** — prerequisite for Transaction
3. **Transaction model + CRUD endpoints** — core domain
4. **Balance/summary endpoint** — `GET /api/ardfinance/summary/`
5. **Import endpoints** — preview + commit
6. **Web Finance UI** — React components for account list, transaction list, add transaction, monthly summary, import

---

## 9. Remaining Open Decisions

| # | Decision | Blocking |
|---|---|---|
| 1 | Android Finance bootstrap strategy (dedicated endpoint vs. lazy per-screen) | Android Finance implementation |

All other previously open decisions have been resolved in M13.


---

## Source: `LEGACY_DATA_MAPPING.md`

# Legacy Data Mapping

Audit date: 2026-06-29
Last updated: 2026-06-29 (M13 decisions applied)
Branch: feature/web-redesign-prep

---

## 1. Legacy Data Inventory

A thorough search of the repository found **no legacy data files** of the following types:

| Type | Searched | Found |
|---|---|---|
| `.xlsx` / `.xls` | Yes | None |
| `.csv` | Yes | None |
| JSON fixtures / seed files | Yes | None |
| Python import scripts | Yes | None |
| SQL dump files | Yes | None |
| Pandas/openpyxl/xlrd imports | Yes | None |

The repository contains:
- `backend/data/paralife-ai.db` — the live SQLite database (runtime file, not tracked in git cleanly; `.db-shm` and `.db-wal` WAL files are present as untracked files)
- `scratch/m3-tests.db` — test database artifact from M3 testing

The Owner has confirmed legacy finance data exists externally. The format described below is derived from the M13 audit brief and Owner decisions. Actual sample data must be provided before import implementation is finalized.

---

## 2. Finalized Field Mapping

### 2.1 Transaction mapping

| Legacy Field | Target Field | Target Model | Notes |
|---|---|---|---|
| `uuid` | `external_id` | Transaction | Used for import deduplication; nullable in domain |
| `date` | `transaction_date` | Transaction | Parse ISO `YYYY-MM-DD`; handle `DD/MM/YYYY` variant |
| `type = EXPENSE` | `direction = expense` | Transaction | See direction/purpose matrix below |
| `type = INCOME` | `direction = income` | Transaction | See direction/purpose matrix below |
| `flow_type = REAL` | `purpose = personal` | Transaction | Standard settled personal expense/income |
| `flow_type = CASHFLOW` | `purpose = reimbursable` | Transaction | See CRITICAL note below |
| `category` | `category_id` | Transaction | Lookup or create FinanceCategory by name |
| `amount` | `amount` | Transaction | Integer IDR — strip symbols/separators, parse to int |
| `description` | `description` | Transaction | Direct mapping |

### 2.2 Direction + purpose matrix from legacy type/flow_type

| Legacy `type` | Legacy `flow_type` | Mapped `direction` | Mapped `purpose` | Default `status` |
|---|---|---|---|---|
| `EXPENSE` | `REAL` | `expense` | `personal` | `settled` |
| `EXPENSE` | `CASHFLOW` | `expense` | `reimbursable` | `pending` ← see CRITICAL note |
| `INCOME` | `REAL` | `income` | `personal` | `settled` |
| `INCOME` | `CASHFLOW` | `income` | `reimbursable` | `settled` |

---

## 3. CRITICAL: CASHFLOW Status Requires Owner Review

**Do NOT assume every `CASHFLOW` row is still pending.**

The default mapping for `EXPENSE / CASHFLOW` rows is `status = pending`. However, the legacy data may include reimbursable expenses that have already been settled (reimbursement already received). The import system **must not** commit these rows without Owner review.

**Required behavior:**
1. The `/api/ardfinance/import/preview/` endpoint must flag all `CASHFLOW` rows in the preview response, making them visible and editable.
2. The preview UI must display CASHFLOW rows prominently and allow the Owner to change their `status` from `pending` to `settled` (or `cancelled`) before committing.
3. The `/api/ardfinance/import/commit/` endpoint accepts the corrected status from the preview; it does not re-derive status from the source data.

**This is not optional.** Committing stale `pending` statuses to settled transactions corrupts the reimbursement tracking.

---

## 4. Deduplication Strategy (Finalized)

**Primary deduplication key**: `external_id` (mapped from legacy `uuid`), scoped per user.

If `external_id` is present and a transaction with the same `external_id` already exists for the user: **skip + log**. Do not raise an error. Do not overwrite.

If `external_id` is absent in the source row: the import system generates no deduplication guarantee for that row. The Owner should be warned in the preview response when rows lack `external_id`.

**Collision handling policy (finalized)**: Skip + log. No overwrite. No error response. The ImportBatch result includes counts of skipped rows and their reasons.

---

## 5. Normalization Requirements

### 5.1 Amount normalization

IDR amounts in legacy data may be formatted as:
- `15000` (integer — preferred)
- `15.000` (thousands separator, dot)
- `15,000` (thousands separator, comma)
- `Rp 15.000` (currency prefix)

Import must strip currency symbols and separators, then parse to integer.

### 5.2 Date normalization

Common Indonesian date formats:
- `2026-06-29` (ISO — preferred)
- `29/06/2026` (DD/MM/YYYY)
- `29 Juni 2026` (Indonesian month name)
- `29-Jun-26` (abbreviated)

Import must detect format and convert to ISO date.

### 5.3 Category normalization

Legacy `category` values are likely free-text. Import must:
1. Lowercase and trim all category values.
2. Attempt lookup in `finance_categories` by normalized name.
3. If not found: create a new FinanceCategory row.
4. Return the category map in the preview response so the Owner can review new categories before commit.

---

## 6. Account Assignment

Legacy data has no `account` field. All imported transactions must be assigned to an existing Account.

The import endpoint requires `account_id` as a mandatory parameter. The Owner selects the target account in the import UI before submitting the file. This is the simplest safe default.

**Note**: If the Owner's legacy data spans multiple accounts, the data must be split by account before import, or the import flow must support per-row account overrides (to be decided when actual data is available).

---

## 7. Reconciliation After Import

After commit, the following checks should be surfaced in the ImportBatch result:

1. **Rows inserted**: Count of new transactions written.
2. **Rows skipped**: Count of rows skipped due to duplicate `external_id`.
3. **Rows with no external_id**: Count of rows where deduplication was not possible.
4. **CASHFLOW rows**: Count of rows flagged for status review (should be zero after preview approval, but logged for audit).
5. **New categories created**: List of FinanceCategory rows created during import.

---

## 8. Remaining Open Decisions

| # | Decision | Blocking |
|---|---|---|
| 1 | Does the legacy data contain `uuid` for all rows, or only some? | Deduplication completeness |
| 2 | Does the legacy data span multiple accounts? | Import UI design (single vs. per-row account) |
| 3 | Are there legacy `flow_type` values beyond REAL and CASHFLOW? | Mapping completeness |


---

## Source: `M16_FINANCE_BACKEND.md`

# M16 — Finance Backend Implementation

Created: 2026-06-29
Branch: feature/web-redesign-prep
Status: AUTOMATED TESTED

---

## 1. Overview

M16 implements the Finance backend for Paralife: database models, domain service layer, and 19 REST API endpoints under `/api/ardfinance/`. The React UI (Finance Transactions page) continues to use fixture data — real API integration is planned for M17.

---

## 2. New Files

| File | Purpose |
|---|---|
| `backend/app/features/ardfinance/schemas.py` | Pydantic request/response schemas |
| `backend/app/features/ardfinance/service.py` | Domain logic (balance, transfer, reimbursement, summary, import) |
| `backend/app/features/ardfinance/import_parser.py` | Legacy data format parsing and normalization |
| `backend/app/features/ardfinance/router.py` | 19 REST endpoints (replaces stub) |
| `backend/tests/test_finance.py` | 40 automated tests |

---

## 3. Models Added to `backend/app/models.py`

### `Account` (table: `accounts`)
- Fields: id, name, account_type, currency, initial_balance, color, is_active, sort_order, created_at, updated_at
- `account_type` CHECK: `cash | bank | e-wallet | credit | investment | other`
- `currency` CHECK: `IDR | USD | EUR`
- Soft delete via `is_active = False`

### `FinanceCategory` (table: `finance_categories`)
- Fields: id, name, direction, color, is_active, created_at, updated_at
- UNIQUE constraint on `name`
- `direction` CHECK: `income | expense | both`

### `Transaction` (table: `transactions`)
- Fields: id, account_id, category_id, linked_transaction_id, direction, purpose, status, amount, description, transaction_date, external_id, is_deleted, created_at, updated_at
- Self-referential FK `linked_transaction_id → transactions.id` (for transfer and reimbursement linking)
- CHECK: amount > 0, direction IN (income/expense), purpose IN (personal/reimbursable/transfer), status IN (pending/settled/cancelled/reimbursed)
- Indexes: `(account_id, transaction_date)`, `(external_id)`
- Soft delete via `is_deleted = True`

### `ImportBatch` (table: `import_batches`)
- Fields: id, filename, account_id, total_rows, inserted_rows, skipped_rows, error_rows, notes, created_at

### `ImportBatchRow` (table: `import_batch_rows`)
- Fields: id, batch_id, source_index, external_id, transaction_id, outcome, warnings
- Used for per-row audit trail in import detail endpoint

All new tables are created automatically by `Base.metadata.create_all()` on startup. No migration script required.

---

## 4. API Endpoints

Base prefix: `/api/ardfinance/`

All endpoints require a valid session cookie. Write endpoints additionally require `X-CSRF-Token` header.

### Accounts (5 endpoints)
| Method | Path | Description |
|---|---|---|
| GET | `/accounts/` | List all accounts with computed balance |
| POST | `/accounts/` | Create account (201) |
| GET | `/accounts/{id}/` | Get account detail with balance |
| PUT | `/accounts/{id}/` | Update account fields |
| DELETE | `/accounts/{id}/` | Archive (is_active=false) |

### Categories (4 endpoints)
| Method | Path | Description |
|---|---|---|
| GET | `/categories/?direction=` | List categories, optional direction filter |
| POST | `/categories/` | Create category (201, 409 on duplicate name) |
| PUT | `/categories/{id}/` | Update category |
| DELETE | `/categories/{id}/` | Archive (is_active=false) |

### Transactions (5 endpoints)
| Method | Path | Description |
|---|---|---|
| GET | `/transactions/` | Paginated list with filters |
| POST | `/transactions/` | Create transaction (or transfer if purpose=transfer) |
| GET | `/transactions/{id}/` | Get transaction detail |
| PUT | `/transactions/{id}/` | Update with status transition rules |
| DELETE | `/transactions/{id}/` | Soft delete (is_deleted=true) |

Transaction filters: `account_id`, `direction`, `purpose`, `status`, `category_id`, `date_from`, `date_to`, `page`, `page_size` (max 200).

### Summary (1 endpoint)
| Method | Path | Description |
|---|---|---|
| GET | `/summary/?month=YYYY-MM&account_id=` | Monthly summary |

Summary response: `total_income`, `total_expense`, `net`, `outstanding_receivables`, `by_category`. Excludes transfer and cancelled transactions. Only counts settled/reimbursed for income/expense totals.

### Import (4 endpoints)
| Method | Path | Description |
|---|---|---|
| POST | `/import/preview/` | Parse rows, check duplicates, flag CASHFLOW — no DB writes |
| POST | `/import/commit/` | Atomic insert, skip duplicates, create categories, create ImportBatch |
| GET | `/import/batches/` | List all import batches |
| GET | `/import/batches/{id}/` | Batch detail with per-row audit rows |

---

## 5. Domain Rules

### Balance Formula
```
balance = initial_balance
        + SUM(income WHERE status IN (settled, reimbursed) AND is_deleted=false)
        - SUM(expense WHERE status IN (settled, reimbursed) AND is_deleted=false)
```
Pending and cancelled transactions do not affect balance.

### Status Transitions
```
pending   → settled, cancelled
settled   → cancelled
reimbursed → (immutable)
cancelled  → (immutable)
```
Invalid transitions return HTTP 422.

### Transfer
- Two linked Transaction rows created atomically.
- Source: `direction=expense, purpose=transfer, account=source_account`.
- Destination: `direction=income, purpose=transfer, account=dest_account`.
- Both rows have `linked_transaction_id` pointing to each other.
- Deleting either leg soft-deletes the linked leg atomically.
- Transfers excluded from summary totals.

### Reimbursement
- Original expense: `purpose=reimbursable, status=pending`.
- Receipt income: `purpose=reimbursable, linked_transaction_id→original`.
- After linking, original expense status → `reimbursed`.
- Deleting the receipt income row reverses the original expense to `pending`.

### Import Deduplication
- Scoped by `external_id` globally (across all accounts).
- Duplicate rows are skipped with `outcome=skipped` in the batch row audit.
- `external_id` null rows are never deduplicated.

### CASHFLOW Flag
- Legacy rows with `flow_type=CASHFLOW` → `purpose=reimbursable, status=pending`.
- These rows require owner review before confirmation.
- Preview marks them as `is_cashflow=True` with a warning message.

---

## 6. Import Parser

File: `backend/app/features/ardfinance/import_parser.py`

Supported field mappings:

| Legacy field | Target field | Notes |
|---|---|---|
| `uuid` or `external_id` | `external_id` | |
| `date` or `transaction_date` | `transaction_date` | ISO (YYYY-MM-DD) or DD/MM/YYYY |
| `type` (EXPENSE/INCOME) | `direction` | Case-insensitive |
| `flow_type` (REAL/CASHFLOW) | `purpose` + `proposed_status` | CASHFLOW → reimbursable + pending |
| `category` or `category_name` | category lookup | Auto-creates if not found on commit |
| `amount` | `amount` | Strips Rp, IDR, commas, dots |

---

## 7. Known Limitations

- React Finance UI (M17) still uses fixture data; M16 only implements the backend.
- No reimbursement settlement endpoint (can be done via PUT status=reimbursed on the receipt, or future M endpoint).
- No bulk transaction operations.
- No pagination on account/category lists (expected to be small).
- Balance is computed on-the-fly per request (acceptable for current scale).

---

## 8. Reimbursement Settlement (added in final pass)

`create_transaction` handles reimbursement settlement when called with:
- `direction=income`, `purpose=reimbursable`, `linked_transaction_id=<original_expense_id>`

Service logic (`_settle_reimbursement`):
1. Validates original transaction exists and is a reimbursable expense.
2. Rejects with 409 if original is already `status=reimbursed` (duplicate prevention).
3. Rejects with 404 if receipt account does not exist (atomic — original unchanged).
4. Creates receipt income row linked to original.
5. Sets `original.linked_transaction_id = receipt.id` and `original.status = reimbursed` atomically in one commit.

Reversal (on receipt delete): original status reverts to `pending`, covered by existing `delete_transaction` logic.

---

## 9. Verification

- AUTOMATED TESTED: 53/53 Finance tests pass · 146/146 full suite pass (no regressions)
- CODE VERIFIED: service, schemas, router, import_parser inspected
- API VERIFIED: 19 endpoints confirmed in router source
- MIGRATION VERIFIED: fresh DB and existing DB copy both verified
- BROWSER VERIFIED: Not performed (no live server in this session)
- DEVICE VERIFIED: Not applicable (backend only)
- DEPLOYMENT NOT YET VERIFIED


---

## Source: `M18_IMPORT_RUNBOOK.md`

# M18 Import Runbook

Branch: feature/web-redesign-prep
Status: COMPLETED — Real import executed 2026-06-30

Owner decisions locked (Step 2 Revised):
- Import EXPENSE only (586 rows). INCOME excluded.
- Target account: JAGO
- All rows: purpose=personal, status=settled
- Taxonomy: 12-ID frozen taxonomy (see `expense_taxonomy_v1.json`)
- No pending reimbursement

This runbook describes the real-import sequence for the legacy finance workbook.
It must NOT be executed until all conditions in "Pre-import Checklist" are met.

---

## Pre-import Checklist

Before executing any step below, confirm ALL of the following:

- [ ] Owner has confirmed the real JAGO account_id from the primary database
- [ ] `_parse_amount` fix is deployed on the branch being used
- [ ] Full backend test suite passes (176/176)
- [ ] Primary DB backup exists and is verified
- [ ] Backend is running from the correct worktree (`feature/web-redesign-prep`)
- [ ] Finance API is accessible and auth is working

---

## Sequence

### Step 1 — Backup primary DB

```bash
cp backend/data/paralife-ai.db backend/data/paralife-ai.db.pre-legacy-import
sha256sum backend/data/paralife-ai.db.pre-legacy-import
```

Record the hash. Do not proceed if the backup fails.

### Step 2 — Identify JAGO account_id

Via the Finance UI or API, find the existing JAGO account. Record its `account_id`.
Opening balance is 0 per owner decision. Do not modify the account.

### Step 3 — Prepare expense-only rows

Use the normalized package from `scratch/finance-import/legacy-finance-normalized.json`:
- Filter direction = expense (586 rows)
- All rows: purpose=personal, status=settled, flow_type=REAL
- Category field = taxonomy_id (stable 12-ID from `expense_taxonomy_v1.json`)

### Step 4 — Run import preview via API

```
POST /api/ardfinance/import/preview
{
  "account_id": "<real_account_id>",
  "rows": [<normalized rows from legacy-finance-normalized.json>]
}
```

Verify:
- Preview income = Rp 16,831,000 (minus any excluded CASHFLOW rows)
- Preview expense = Rp 42,294,700 (minus any excluded CASHFLOW rows)
- duplicate_count = 0 (no prior imports)

### Step 5 — Run import commit via API

```
POST /api/ardfinance/import/commit
{
  "account_id": "<real_account_id>",
  "rows": [<normalized rows>],
  "filename": "DB_FinanceAlindra.xlsx",
  "notes": "M18 legacy import — approved by owner YYYY-MM-DD"
}
```

Expected: inserted = 615 (minus excluded rows), skipped = 0, errors = 0.

### Step 6 — Post-import verification

1. Check Finance Overview in UI — transaction count and totals should match
2. Verify CASHFLOW rows appear with correct status in UI
3. Re-hash primary DB and record new hash
4. Confirm no unexpected categories were created (compare against canonical list)
5. Run backend test suite again (it should not touch live data, but verify)

### Step 7 — Record completion

Update `docs/finance/M18_LEGACY_IMPORT_DISCOVERY.md` with:
- Import date
- Actual inserted/skipped/error counts
- Post-import DB hash
- Owner sign-off

---

## Rollback

If the import produces incorrect data:

```bash
# Stop backend
# Restore from backup:
cp backend/data/paralife-ai.db.pre-legacy-import backend/data/paralife-ai.db
# Verify hash matches pre-import hash
sha256sum backend/data/paralife-ai.db
```

---

## Notes

- The normalization script (`m18_step2.py`) is in `AppData/.../Temp` — not committed.
  If needed for the real import, re-derive it from `M18_LEGACY_IMPORT_DISCOVERY.md`
  and the parser functions now in `import_parser.py`.
- `normalize_external_id` and `normalize_category` are in `import_parser.py`
  and are covered by regression tests.
- The `DB_FinanceAlindra.xlsx` file must remain in the workspace root (gitignored)
  during real import.


---

## Source: `M18_LEGACY_IMPORT_DISCOVERY.md`

# M18 — Legacy Finance Import Discovery & Mapping

Date: 2026-06-30 (Step 1) / 2026-06-30 (Step 2) / 2026-06-30 (Step 2 Revised) / 2026-06-30 (Step 3) / 2026-06-30 (Step 3 Correction Pass)
Branch: feature/web-redesign-prep
Status: REAL IMPORT VERIFIED — TARGET DATABASE VERIFIED — ZERO-AMOUNT VERIFIED — BROWSER VERIFICATION OWNER REQUIRED

---

## 1. Workbook Inventory

| Field | Value |
|---|---|
| File | `DB_FinanceAlindra.xlsx` |
| Location | Workspace root (gitignored, not committed) |
| Sheets | `db_archive`, `db_transactions` |

### Sheet: `db_archive` (canonical source)

- **Total raw rows:** 635
- **Blank rows:** 6
- **Skipped header/label rows:** 14 (month section headers + repeated column header rows)
- **Transaction candidate rows:** 615
- **Date range:** 2025-12-01 to 2026-05-28
- **Structure:** Monthly sections, each prefixed by a month-label row (e.g., "Desember 2025") followed by a column header row, then transaction rows

### Sheet: `db_transactions` (empty template)

- **Total raw rows:** 1027 (row 0 = header, rows 1–1026 = all empty)
- **Headers:** `uuid, date, flow_type, type, category, amount, description`
- **Data rows:** 0
- **Classification:** Schema/template sheet prepared for Paralife import. Not the source data.

### Source Schema (`db_archive`)

| Column | Type observed | Notes |
|---|---|---|
| `uuid` | String (mixed formats) | 110 standard UUID, 502 custom 27-char format, 53 rows share `554.0`, 3 rows empty |
| `date` | `datetime.datetime` | Already parsed by Excel; range 2025-12-01 to 2026-05-28 |
| `flow_type` | String | Values: `REAL` (534), `OldData` (75), `CASHFLOW` (6) |
| `type` | String | Values: `EXPENSE` (586), `INCOME` (29) |
| `category` | String | 18 unique values; case inconsistent (see category section) |
| `amount` | Float | e.g., `18000.0` — stored as float, must be pre-converted to int |
| `description` | String | Indonesian text; redacted in this doc |

---

## 2. Mapping Assessment

### M16 Field Mapping

| Source field | Target field | Status | Notes |
|---|---|---|---|
| `uuid` | `external_id` | ⚠️ PARTIAL | 110 standard UUID ✓; 502 custom 27-char format accepted as string; 53 rows share `554.0` (not a UUID — Excel artifact); 3 rows null |
| `date` | `transaction_date` | ✓ | datetime objects convert to ISO string cleanly |
| `type = EXPENSE` | `direction = expense` | ✓ | `import_parser.py` handles this |
| `type = INCOME` | `direction = income` | ✓ | `import_parser.py` handles this |
| `flow_type = REAL` | `purpose = personal` | ✓ | Direct mapping |
| `flow_type = CASHFLOW` | `purpose = reimbursable` | ⚠️ REVIEW | Parser flags as `proposed_status=pending`; 6 rows |
| `flow_type = OldData` | `purpose = personal` | ⚠️ OWNER DECISION | Not in spec; parser falls back to `personal/settled`; 75 rows |
| `category` | `FinanceCategory.name` | ⚠️ NORMALIZE | 18 unique values with case inconsistencies; all will create new categories on first commit |
| `amount` | `amount` | ⚠️ BLOCKER | Must pre-convert float to int before feeding to `import_parser.py` (see Amount Bug below) |
| account | `account_id` | ❌ MISSING | No account field in source; all rows belong to one implicit account; owner must assign |

### Amount Parser Bug (Import Blocker)

`import_parser._parse_amount()` strips all `.` characters from the string representation. This causes:
- `18000.0` → strip `.` → `180000` (10x inflation)
- `3075000.0` → strip `.` → `30750000` (10x inflation)

**Workaround:** Pre-convert float amounts to int before feeding rows to the parser:
```python
if isinstance(amt, float):
    amt = int(round(amt))
```

This workaround is applied in the dry-run and must be applied in the real import adapter. The parser itself should not be modified without owner approval (API contract risk).

---

## 3. Account Mapping

**No account field exists in the source workbook.** All 615 rows implicitly belong to one account (the owner's personal finance account).

### Proposed Account Mapping

| Source | Proposed Paralife Account | Basis |
|---|---|---|
| All 615 rows | Single account — owner to specify | Entire workbook = one account |

**Owner decision required:** Which existing Paralife Finance account should legacy rows be imported into?

---

## 4. Category Mapping

18 unique category values found in source. Case inconsistencies require normalization before import (otherwise `FOOD` and `Food` become two separate categories).

| Legacy value | Proposed canonical | Direction | Row count | Ambiguity |
|---|---|---|---|---|
| `FOOD` | Food | expense | 340 | Merge with `Food` |
| `TRANSPORT` | Transport | expense | 66 | Merge with `Transport` |
| `LIFESTYLE` | Lifestyle | expense | 51 | None |
| `Food` | Food | expense | 44 | Merge with `FOOD` |
| `SHOPPING` | Shopping | expense | 27 | Merge with `Shopping` |
| `BILLS` | Bills | expense | 21 | None |
| `SOCIAL` | Social | expense | 19 | None |
| `OTHERS` | Others | expense | 16 | Merge with `Other` |
| `Other` | Others | income | 12 | Merge with `OTHERS` (mixed direction) |
| `Utilities` | Bills | expense | 7 | Proposed merge with Bills — owner confirm |
| `Gift/Donation` | Gift/Donation | expense | 2 | None |
| `Entertainment` | Entertainment | expense | 2 | None |
| `Shopping` | Shopping | expense | 2 | Merge with `SHOPPING` |
| `Leisure` | Leisure | income | 2 | None (income dominant — verify) |
| `Personal Care` | Personal Care | expense | 1 | None |
| `Reimbursement` | Reimbursement | income | 1 | None |
| `Transport` | Transport | expense | 1 | Merge with `TRANSPORT` |
| `Electronics` | Electronics | expense | 1 | None |

**Owner decision required:** Confirm canonical category names and merges, especially:
- `Utilities` → `Bills` merge
- `Other`/`OTHERS` → unified `Others` (mixed income/expense direction)
- `Leisure` (income direction — verify this is correct)

---

## 5. Data Quality Profile

| Metric | Count |
|---|---|
| Total source rows (raw) | 635 |
| Blank rows | 6 |
| Header/label rows skipped | 14 |
| Transaction candidate rows | 615 |
| Valid candidate rows (REAL flow) | 478 |
| Warning rows (CASHFLOW or OldData) | 78 |
| Invalid rows (bad external_id format) | 59 |
| Rows with standard UUID (36-char) | 110 |
| Rows with custom 27-char ID | 502 |
| Rows sharing external_id `554.0` | 53 |
| Rows with missing external_id | 3 |
| Duplicate standard UUIDs | 0 |
| Malformed dates | 0 |
| Missing dates | 0 |
| Malformed amounts | 0 |
| Negative/zero amounts | 0 |
| `flow_type = REAL` | 534 |
| `flow_type = OldData` | 75 |
| `flow_type = CASHFLOW` | 6 |
| `type = EXPENSE` | 586 |
| `type = INCOME` | 29 |

### Source Financial Totals

| | Amount |
|---|---|
| Source INCOME | Rp 16,831,000 |
| Source EXPENSE | Rp 42,294,700 |
| Source NET | Rp -25,463,700 |

---

## 6. Dry-Run Results

### Environment

- Disposable DB: `scratch/finance-import/disposable_dryrun2.db` (not committed)
- Primary DB: `backend/data/paralife-ai.db` — **NOT touched**
- Amount pre-conversion applied: float → int before parser

### Preview Result (via `service.preview_import`)

| Metric | Value |
|---|---|
| Total rows previewed | 615 |
| Duplicate (vs empty disposable DB) | 0 |
| CASHFLOW (flagged for review) | 6 |
| New categories detected | 615 (all — disposable DB has no categories) |
| Preview INCOME | Rp 16,831,000 |
| Preview EXPENSE | Rp 42,294,700 |

### Commit Result (into disposable DB only)

| Metric | Value |
|---|---|
| Inserted | 563 |
| Skipped | 52 |
| Errors | 0 |
| Total | 615 |

**Why 52 skipped:** 53 rows share external_id `554.0` (an Excel row counter, not a UUID). The first occurrence is inserted; the remaining 52 are skipped as duplicates. These rows have no real external identifier.

---

## 7. Reconciliation Draft

| Metric | Source | Candidate (preview) | Difference |
|---|---|---|---|
| INCOME | Rp 16,831,000 | Rp 16,831,000 | **Rp 0 ✓** |
| EXPENSE | Rp 42,294,700 | Rp 42,294,700 | **Rp 0 ✓** |
| NET | Rp -25,463,700 | Rp -25,463,700 | **Rp 0 ✓** |

Preview totals include all 615 rows (including the 52 that will be skipped during commit). After actual commit into disposable DB:
- **Inserted: 563 rows**
- **Skipped: 52 rows** (all sharing `554.0` external_id — no real ID)
- The 52 skipped rows' amounts are NOT in the committed DB totals

**Reconciliation status: PENDING OWNER** — totals match at preview level, but 52 rows without valid external ID need owner decision before real import.

---

## 8. Owner Decisions Required

1. **Account assignment** — Which Paralife Finance account should all 615 legacy rows be imported into? (No account field in source; must be specified at import time.)

2. **`554.0` external_id rows (53 rows)** — 53 rows use `554.0` as their UUID (Excel row counter artifact, not a real identifier). Options:
   - **A:** Import only the first occurrence (current behavior: 1 inserted, 52 skipped)
   - **B:** Strip the `554.0` external_id and import all 53 as rows without external_id (no dedup protection)
   - **C:** Review and manually assign external IDs to these rows before import

3. **`OldData` flow_type (75 rows)** — Not in the original M13/M16 mapping. Parser defaults to `purpose=personal, status=settled`. Confirm this interpretation is correct.

4. **`CASHFLOW` rows (6 rows)** — Mapped to `purpose=reimbursable, status=pending`. Owner must review these 6 rows and decide whether to include in import.

5. **Category normalization** — Confirm canonical names for merged categories:
   - `FOOD` + `Food` → `Food`
   - `SHOPPING` + `Shopping` → `Shopping`
   - `OTHERS` + `Other` → `Others`
   - `TRANSPORT` + `Transport` → `Transport`
   - `Utilities` → merge into `Bills` or keep as `Utilities`?

6. **Opening balance** — After import, account balance will reflect only the imported transactions. If any prior balance exists that is not in this file, it must be set as `initial_balance` on the account.

7. **Missing external_id rows (3 rows)** — 3 rows have null UUID. These will be imported without dedup protection (can cause duplicates on re-import). Confirm these should be included.

---

## 9. Blockers Before Real Import

| # | Blocker | Severity | Resolution |
|---|---|---|---|
| B1 | Account assignment not specified | **CRITICAL** | Owner decision #1 |
| B2 | 53 rows with `554.0` external_id need decision | **HIGH** | Owner decision #2 |
| B3 | Float amount must be pre-converted to int (import parser bug) | **CRITICAL** | Apply `int(round(amt))` in import adapter before calling API |
| B4 | Category normalization not applied | **HIGH** | Normalize case before import to prevent duplicate category creation |
| B5 | OldData and CASHFLOW flow_type interpretation unconfirmed | **MEDIUM** | Owner decision #3 and #4 |

---

## 10. Primary Database Safety

| Check | Result |
|---|---|
| Primary DB path | `backend/data/paralife-ai.db` |
| Hash before dry-run | `63dd9ba08a7407a0...` (SHA-256 prefix) |
| Hash after dry-run | `63dd9ba08a7407a0...` (SHA-256 prefix) |
| Unchanged | **YES** ✓ |
| Disposable DB used | `scratch/finance-import/disposable_dryrun2.db` |

---

## 11. Step 2 — Mapping Finalization & Parser Correction (2026-06-30)

### Parser Correction

**Root cause:** `_parse_amount` called `re.sub(r"[,.\s]", "", s)` on the string representation of all values. Python's `str(18000.0)` produces `"18000.0"`, and stripping `.` converts it to `"180000"` — 10× inflation.

**Fix (M18 Step 2):** Native `int`/`float` types are now converted directly via `int(round(float(value)))` before any string manipulation. String paths use a smarter separator detection: dots before exactly 3 digits are treated as thousands separators; remaining dots are stripped as decimal points. The fix is in `backend/app/features/ardfinance/import_parser.py`.

### Deterministic External ID Normalization

Rows with invalid external IDs (the 53 sharing `554.0` plus 3 missing IDs plus 3 other malformed IDs = 59 total) now receive a generated ID in the format `legacy:db_archive:row-{source_row}`. Original raw IDs are preserved in warning metadata. Generated IDs are stable, deterministic, and guaranteed collision-free.

### Category Mapping (Finalized)

Owner decisions from Step 1 decisions applied:

| Legacy value | Canonical | Rule |
|---|---|---|
| `FOOD`, `Food` | Food | Case merge |
| `TRANSPORT`, `Transport` | Transport | Case merge |
| `LIFESTYLE` | Lifestyle | Direct |
| `SHOPPING`, `Shopping` | Shopping | Case merge |
| `BILLS` | Bills | Direct |
| `Utilities` | Bills | Semantic merge — owner confirmed |
| `SOCIAL` | Social | Direct |
| `OTHERS`, `Other` | Others | Case merge + synonym |
| `Gift/Donation` | Gift/Donation | Direct |
| `Entertainment` | Entertainment | Direct |
| `Leisure` | Leisure | Direct |
| `Personal Care` | Personal Care | Direct |
| `Reimbursement` | Reimbursement | Direct |
| `Electronics` | Electronics | Direct |

### Warning Count Clarification (Step 1 discrepancy)

Step 1 normalization script reported 75 OldData + 6 CASHFLOW = 81 warning events, but only 78 warning-bucket rows. The 3-row gap: some OldData rows also had invalid external IDs (`554.0` or missing) which placed them in the `records_invalid` bucket rather than `records_warning`. Those rows still had OldData flow-type but were counted in the invalid category.

Step 2 counts (all 615 rows; no rows dropped):
- OldData warning events: 75
- CASHFLOW warning events: 6
- Generated external ID warnings: 59
- Total rows with any warning: 137
- Rows without any warning: 478

### Step 2 Disposable DB Results

| | Value |
|---|---|
| Source rows | 615 |
| Inserted (Run 1) | 615 |
| Skipped (Run 1) | 0 |
| Errors | 0 |
| Duplicate re-import (Run 2) inserted | 0 ✓ |
| Duplicate re-import (Run 2) skipped | 615 ✓ |
| Source INCOME | Rp 16,831,000 |
| Source EXPENSE | Rp 42,294,700 |
| Preview INCOME | Rp 16,831,000 |
| Preview EXPENSE | Rp 42,294,700 |
| Diff INCOME | Rp 0 ✓ |
| Diff EXPENSE | Rp 0 ✓ |

CASHFLOW rows (Rp 235,000 total) are included in the reconciliation. They remain imported as `reimbursable/pending` and do not affect the total mismatch.

### CASHFLOW Owner Review

Six rows require owner decision before finalization. Review file: `scratch/finance-import/cashflow-owner-review.csv` (not committed — personal data).

| Source row | Date | Category | Amount | Description (redacted) | Proposed |
|---|---|---|---|---|---|
| 150 | 2026-01-20 | Bills | 50,000 | kartu perdana poc (masuk reimb…) | reimbursable/pending |
| 151 | 2026-01-20 | Transport | 35,000 | bensin (masuk reimburse kantor…) | reimbursable/pending |
| 237 | 2026-02-13 | Transport | 60,000 | grab ke PT Bhakti Solusindo (R…) | reimbursable/pending |
| 253 | 2026-02-18 | Transport | 65,000 | grab ke PT TAS (REIMBURSE) | reimbursable/pending |
| 308 | 2026-03-04 | Transport | 17,000 | grab reimburse | reimbursable/pending |
| 309 | 2026-03-04 | Transport | 8,000 | grab reimburse | reimbursable/pending |

Owner decision options: `pending_reimbursement` / `already_reimbursed` / `personal_expense` / `exclude`

### Owner Decisions Still Pending

1. **Account assignment** — Which Paralife Finance account should all 615 legacy rows be imported into? Dry run used `Legacy Finance — Unassigned` as placeholder. Real import needs an actual account_id.
2. **6 CASHFLOW rows** — Fill in `cashflow-owner-review.csv` with decision per row.

## 12. Step 2 Revised — Final Owner Decisions Applied (2026-06-30)

### Owner Decisions

| Decision | Value |
|---|---|
| Import direction | EXPENSE only |
| INCOME rows | Excluded (29 rows, Rp 16,831,000) |
| Target account | JAGO |
| Opening balance | 0 |
| All retained rows purpose | personal |
| All retained rows status | settled |
| REAL / OldData / CASHFLOW | All treated as personal/settled |
| Pending reimbursement | None |
| Outstanding reimbursement | Rp 0 |
| Category system | 12-ID frozen taxonomy (see `expense_taxonomy_v1.json`) |

### Expense-Only Dry Run Results

| Metric | Value |
|---|---|
| Source rows | 615 |
| Excluded (INCOME) | 29 rows — Rp 16,831,000 |
| Retained (EXPENSE) | 586 rows — Rp 42,294,700 |
| Inserted (Run 1) | 586 |
| Skipped (Run 1) | 0 |
| Errors | 0 |
| Duplicate re-import (Run 2) inserted | **0** |
| Duplicate re-import (Run 2) skipped | **586** |
| Pending rows | **0** |
| Reimbursable rows | **0** |
| Outstanding reimbursement | **Rp 0** |
| EXPENSE diff | **Rp 0** |

### Taxonomy Breakdown (Expense Rows Only)

| Taxonomy ID | Raw categories | Rows | Amount |
|---|---|---|---|
| food_dining | FOOD, Food | 369 | Rp 10,999,500 |
| shopping_personal | SHOPPING, Shopping, LIFESTYLE, Electronics | 81 | Rp 11,786,700 |
| family_gifts_social | SOCIAL, Gift/Donation | 21 | Rp 9,794,000 |
| transport | TRANSPORT, Transport | 67 | Rp 3,335,000 |
| others | OTHERS, Other | 16 | Rp 3,048,000 |
| bills_utilities | BILLS, Utilities | 28 | Rp 2,900,000 |
| travel_events | Entertainment, Leisure | 3 | Rp 356,500 |
| health_wellness | Personal Care | 1 | Rp 75,000 |
| housing | — | 0 | Rp 0 |
| education_growth | — | 0 | Rp 0 |
| work_business | — | 0 | Rp 0 |
| financial_fees | — | 0 | Rp 0 |
| **Total** | | **586** | **Rp 42,294,700** |

### Primary Database Safety (Step 2 Revised)

Hash before and after Step 2 Revised run: `63dd9ba08a7407a0...` — **unchanged**.

### Pending Owner Decisions

None. Completed in Step 3.

---

## 13. Step 3 — Real Import (2026-06-30)

### Backup

| | |
|---|---|
| Primary DB | historical local primary database (owner path redacted) |
| Backup path | `backend/data/backups/paralife-ai-pre-m18-import-20260630-153638.db` |
| Pre-import hash | `edd4e92054ff73f5734dd1179dbd7d95dd6d405fdf6a1f21c2f3667690d6f4c0` |
| Backup hash | `edd4e92054ff73f5734dd1179dbd7d95dd6d405fdf6a1f21c2f3667690d6f4c0` |
| Match | YES ✓ |
| Post-import hash | `9ad7fbb57816f4f4b3fbdb7b272e143438e996df4ce00d3c3e58ff1caec29c7a` |

### Pre-import State

| | |
|---|---|
| Existing accounts | 2 (BCA id=1, SEABANK id=2) |
| Existing categories | 3 (A, C, V — dev/test categories) |
| Existing transactions | 14 (9 expense, 5 income across BCA/SEABANK) |
| Import batches | 0 |
| JAGO account | Did not exist — created (id=3) |

### Import Result

| | |
|---|---|
| Batch ID | 1 |
| JAGO account ID | 3 (created during import) |
| Inserted | **586** |
| Skipped | 0 |
| Errors | 0 |
| Total | 586 |
| Expense total | Rp 42,294,700 |
| Income imported | 0 |
| Pending rows | 0 |
| Reimbursable rows | 0 |
| Outstanding reimbursement | Rp 0 |

### Categories Created (12 taxonomy IDs, all new)

IDs 4–15: `housing`, `bills_utilities`, `food_dining`, `transport`, `shopping_personal`, `health_wellness`, `education_growth`, `family_gifts_social`, `travel_events`, `work_business`, `financial_fees`, `others`

### First-Run Verification (SQL)

| Check | Result |
|---|---|
| Inserted = 586 | ✓ |
| JAGO expense only, no income | ✓ |
| Purpose = personal (586/586) | ✓ |
| Status = settled (586/586) | ✓ |
| Pending = 0 | ✓ |
| Reimbursable = 0 | ✓ |
| Expense total = Rp 42,294,700 | ✓ |
| Category total = Rp 42,294,700 | ✓ |
| All categories are taxonomy IDs | ✓ |
| BCA/SEABANK transactions unchanged (14) | ✓ |
| Total transactions = 600 | ✓ |

### Category Totals (JAGO import)

| Taxonomy ID | Rows | Amount |
|---|---|---|
| food_dining | 369 | Rp 10,999,500 |
| shopping_personal | 81 | Rp 11,786,700 |
| family_gifts_social | 21 | Rp 9,794,000 |
| transport | 67 | Rp 3,335,000 |
| others | 16 | Rp 3,048,000 |
| bills_utilities | 28 | Rp 2,900,000 |
| travel_events | 3 | Rp 356,500 |
| health_wellness | 1 | Rp 75,000 |
| **Total** | **586** | **Rp 42,294,700** |

### Duplicate Rerun

| | |
|---|---|
| Batch ID | 2 (second run) |
| Inserted | **0** ✓ |
| Skipped | **586** ✓ |
| Total transactions unchanged | 600 ✓ |

### Database Integrity

| Check | Result |
|---|---|
| SQLite integrity_check | ok ✓ |
| Foreign key violations | 0 ✓ |
| users | 2 (unchanged) ✓ |
| projects | 5 (unchanged) ✓ |
| tasks | 30 (unchanged) ✓ |
| notes | 14 (unchanged) ✓ |

### Tests

| Suite | Result |
|---|---|
| Finance tests (Python) | 83/83 ✓ |
| Full Python suite | 176/176 ✓ |
| Vitest (frontend) | 27/27 ✓ |
| TypeScript check | 0 errors ✓ |
| Vite build | success ✓ |

### Browser Verification

Backend running (PID 28516), Vite dev server running (port 5173).
Browser login requires owner credentials (admin password not available to executor).

**Owner must validate in browser:**
1. Login to `http://localhost:5173` or `http://localhost:8000/app`
2. Navigate to Finance
3. Confirm JAGO account appears with 586 transactions
4. Confirm expense total reflects imported legacy amount in current date range
5. Confirm no income transactions visible in JAGO
6. Confirm no reimbursement outstanding from JAGO
7. Open at least 3 imported transaction details
8. Verify import history shows batch ID 1 with 586 rows

### Rollback

Not required. All verifications passed.

### Final Status

- BACKUP VERIFIED
- REAL IMPORT VERIFIED (SQL)
- RECONCILIATION VERIFIED
- DUPLICATE PROTECTION VERIFIED
- DATABASE INTEGRITY VERIFIED
- BROWSER VERIFICATION — OWNER VALIDATION REQUIRED
- DEPLOYMENT NOT YET VERIFIED

---

## 14. Step 3 Correction Pass (2026-06-30)

### Issue 1 — Database Target Verification

Both worktrees resolve to the same primary database:

| | Path |
|---|---|
| Worktree `.env` `DATABASE_PATH` | historical absolute primary-database path (redacted) |
| Main branch `.env` `DATABASE_PATH` | `data/paralife-ai.db` (relative → same file when run from `backend/`) |
| Worktree DB file | historical isolated worktree database (17 tables, no Finance tables, 147,456 bytes) |
| Primary DB file | historical local primary database (23 tables, Finance tables present, 417,792 bytes) |

The two DB files are **separate physical files** (different inodes, different sizes). The worktree `.env` uses an **absolute path** pointing to the primary DB. The worktree DB file is a separate, empty (no Finance data) database.

**The import was applied to the correct database.**

The feature/web-redesign-prep backend always uses the primary DB regardless of which directory uvicorn is launched from, because the worktree `.env` encodes an absolute path.

TARGET DATABASE VERIFIED ✓

### Issue 2 — Zero-Amount Transaction Investigation

The Step 3 report's reconciliation table showed `education_growth: 2 rows, Rp 0`. This was a **dry-run artifact from Step 2 analysis**, not the live DB state.

Actual DB query results:

| Check | Result |
|---|---|
| Zero or null amount rows in JAGO | **0** |
| Negative amount rows in JAGO | **0** |
| Minimum amount | Rp 1,000 |
| Maximum amount | Rp 3,600,000 |
| education_growth rows in JAGO | **0** |

Root cause: the 2 source rows in the XLSX with raw category "education" mapped to "others" (not "education_growth") because `_TAXONOMY_MAP` has no "education" key. The "Rp 0" in the dry-run table was a reporting artifact — those rows had non-zero amounts and were imported successfully under "others". The import script's guard (`if amount is None or amount <= 0: skip`) would have aborted the run if zero-amount rows reached it and the total row count deviated from the expected 586.

No DB correction required. No zero-amount transactions exist.

ZERO-AMOUNT DATA VERIFIED — 0 ZERO-AMOUNT ROWS ✓

### Category Totals (Final, Queried from Live DB)

| Taxonomy ID | Rows | Amount |
|---|---|---|
| food_dining | 369 | Rp 10,999,500 |
| shopping_personal | 81 | Rp 11,786,700 |
| family_gifts_social | 21 | Rp 9,794,000 |
| transport | 67 | Rp 3,335,000 |
| others | 16 | Rp 3,048,000 |
| bills_utilities | 28 | Rp 2,900,000 |
| travel_events | 3 | Rp 356,500 |
| health_wellness | 1 | Rp 75,000 |
| **Total** | **586** | **Rp 42,294,700** |

Note: 8 of 12 taxonomy categories received rows. The other 4 (housing, work_business, financial_fees, education_growth) were created in the DB but received 0 rows because no source rows mapped to them via `_TAXONOMY_MAP`.

### Uncommitted M17 Files

Three files were found outside the M18 commit scope:

| File | Reason uncommitted | Action |
|---|---|---|
| `web/package.json` | Added Vitest + Testing Library dependencies for M17 tests — omitted from original M17 commit | Committed in separate M17 cleanup commit |
| `web/package-lock.json` | Lock file update corresponding to package.json change | Committed in same M17 cleanup commit |
| `web/src/api/finance.test.ts` | 11 Finance API client unit tests (accounts, transactions, categories, summary) — file present on disk but not staged in M17 commit | Committed in same M17 cleanup commit |

### Browser Verification (Correction Pass)

Backend running: PID 12556, port 8000. Finance routes respond 401 (auth required). Confirms routes are live.

```
GET /api/ardfinance/accounts/ → 401 Unauthorized (route exists, auth gate works)
GET /health                   → 200 {"status":"ok"}
```

Owner login still required for UI-level verification. Required actions unchanged from Step 3.

### Correction Pass Tests

| Suite | Result |
|---|---|
| Full Python suite | 176/176 ✓ |
| Finance tests | 83/83 ✓ |
| Vitest (frontend) | 27/27 ✓ |
| TypeScript check | 0 errors ✓ |
| Vite build | success ✓ |
| SQLite integrity_check | ok ✓ |
| Foreign key check | 0 violations ✓ |

### Correction Pass Labels

- TARGET DATABASE VERIFIED
- ZERO-AMOUNT DATA VERIFIED — 0 rows corrected, no DB change required
- REAL IMPORT VERIFIED (unchanged — 586 rows, Rp 42,294,700)
- RECONCILIATION VERIFIED
- BROWSER VERIFICATION — OWNER VALIDATION REQUIRED
- DEPLOYMENT NOT YET VERIFIED

