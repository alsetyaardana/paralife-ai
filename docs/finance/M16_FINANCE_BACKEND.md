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
