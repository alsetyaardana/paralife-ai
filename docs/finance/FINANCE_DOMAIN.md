# Finance Domain Model

Created: 2026-06-29
Branch: feature/web-redesign-prep
Status: Finalized for M13 implementation

---

## 1. Overview

The Finance domain uses four tables:

| Table | Purpose |
|---|---|
| `accounts` | Financial accounts (bank, cash, e-wallet, credit card) |
| `finance_categories` | Transaction classification labels |
| `transactions` | All money events (income, expense, transfer legs, adjustments) |
| `import_batches` | Audit log for bulk import operations |

There is no separate Transfer table. Transfers are represented as two linked Transaction rows.

---

## 2. Entity: Account

**Table name**: `accounts`

| Field | Type | Required | Nullable | Notes |
|---|---|---|---|---|
| `id` | integer (PK, autoincrement) | yes | no | |
| `name` | string(160) | yes | no | e.g., "BCA Savings", "GoPay", "Cash" |
| `account_type` | string(30) | yes | no | Enum: `checking`, `savings`, `e_wallet`, `credit_card`, `cash`, `investment` |
| `currency` | string(10) | yes | no | Default `"IDR"` |
| `initial_balance` | integer | yes | no | Balance at account creation, integer IDR. Default 0. |
| `color` | string(20) | no | yes | UI display color (hex or named) |
| `is_active` | boolean | yes | no | Default `true`. Set to `false` for archived accounts. |
| `sort_order` | integer | yes | no | Default 0. Used for display ordering. |
| `created_at` | datetime | yes | no | UTC, set on insert |
| `updated_at` | datetime | yes | no | UTC, updated on every write |

**Indexes**:
- PK on `id`
- No unique constraint on `name` — the Owner may have two accounts with similar names

**Computed field (not stored)**:
- `balance` = `initial_balance` + sum of settled income transactions − sum of settled expense transactions

**Soft delete**: `is_active = false`. An account with linked transactions cannot be hard-deleted. The delete endpoint sets `is_active = false`.

---

## 3. Entity: FinanceCategory

**Table name**: `finance_categories`

| Field | Type | Required | Nullable | Notes |
|---|---|---|---|---|
| `id` | integer (PK, autoincrement) | yes | no | |
| `name` | string(120) | yes | no | e.g., "Food", "Transport", "Salary" |
| `direction` | string(10) | yes | no | Enum: `income`, `expense`, `both`. Controls which transactions can reference this category. |
| `color` | string(20) | no | yes | UI display color |
| `sort_order` | integer | yes | no | Default 0 |
| `is_active` | boolean | yes | no | Default `true` |
| `created_at` | datetime | yes | no | UTC |

**Indexes**:
- PK on `id`
- Unique constraint on `(name)` — category names must be unique per user (single-user system)

**Soft delete**: `is_active = false`. A category referenced by existing transactions cannot be hard-deleted. The delete endpoint sets `is_active = false`.

---

## 4. Entity: Transaction

**Table name**: `transactions`

| Field | Type | Required | Nullable | Notes |
|---|---|---|---|---|
| `id` | integer (PK, autoincrement) | yes | no | |
| `account_id` | integer (FK → accounts.id) | yes | no | The account this transaction affects |
| `category_id` | integer (FK → finance_categories.id) | no | yes | May be null (uncategorized) |
| `direction` | string(10) | yes | no | Enum: `income`, `expense` |
| `purpose` | string(20) | yes | no | Enum: `personal`, `reimbursable`, `transfer`, `adjustment` |
| `status` | string(20) | yes | no | Enum: `settled`, `pending`, `reimbursed`, `cancelled` |
| `amount` | integer | yes | no | Always positive, integer IDR |
| `transaction_date` | date | yes | no | ISO 8601 `YYYY-MM-DD` |
| `description` | string(240) | yes | no | |
| `counterparty` | string(160) | no | yes | Merchant, sender, or recipient name |
| `linked_transaction_id` | integer (FK → transactions.id) | no | yes | Self-referential. See linking rules below. |
| `external_id` | string(36) | no | yes | Import deduplication key (UUID from source). Unique per user when not null. |
| `is_deleted` | boolean | yes | no | Default `false`. Soft delete flag. |
| `created_at` | datetime | yes | no | UTC |
| `updated_at` | datetime | yes | no | UTC |

**Indexes**:
- PK on `id`
- Index on `(account_id, transaction_date)` — for account history queries
- Index on `transaction_date` — for period queries
- Index on `external_id` (partial, where not null) — for import deduplication
- Index on `linked_transaction_id` — for linked transaction lookups

**Constraints**:
- `amount` must be > 0
- `direction` must be `income` or `expense`
- `purpose` must be one of the four enum values
- `status` must be one of the four enum values
- `category_id` FK must reference an active `finance_categories` row (enforced at application layer, not DB-level given SQLite limitations)

---

## 5. Transaction Usage Matrix

| Pattern | `direction` | `purpose` | `status` | `linked_transaction_id` | Notes |
|---|---|---|---|---|---|
| Personal expense | `expense` | `personal` | `settled` | null | Standard expense, no reimbursement expected |
| Reimbursable expense | `expense` | `reimbursable` | `pending` | null initially | Expense paid on behalf of employer/client; reimbursement expected |
| Reimbursement received | `income` | `reimbursable` | `settled` | → original expense `id` | The money coming back; links back to the original reimbursable expense |
| Transfer (source leg) | `expense` | `transfer` | `settled` | → destination leg `id` | Deducts from source account |
| Transfer (destination leg) | `income` | `transfer` | `settled` | → source leg `id` | Adds to destination account |
| Adjustment | `income` or `expense` | `adjustment` | explicit | null | Manual correction entry; status must be set explicitly |

**When a reimbursable expense is fully paid back**: update the original transaction `status` to `reimbursed`. The reimbursement received transaction has `status = settled`.

---

## 6. Balance Calculation Rules

Account balance is computed on-the-fly from the `transactions` table. No running balance column is stored.

```
balance = initial_balance
        + SUM(amount WHERE account_id = X AND direction = 'income' AND is_deleted = false AND status IN (...))
        - SUM(amount WHERE account_id = X AND direction = 'expense' AND is_deleted = false AND status IN (...))
```

**Open decision**: Which statuses are included in balance calculation?

| Option | Included statuses | Behavior |
|---|---|---|
| A — Settled only | `settled`, `reimbursed` | Conservative: pending transactions do not affect balance. Closest to actual bank balance. |
| B — Settled + pending | `settled`, `reimbursed`, `pending` | Includes committed but not yet cleared transactions. |

**Recommendation**: Option A (settled + reimbursed only) for the account balance shown on the accounts list. The summary endpoint can expose both a "settled balance" and a "projected balance" (including pending) as separate fields.

**This remains an open decision.** The implementer must confirm with the Owner before writing the balance query.

---

## 7. Soft Delete Behavior

| Entity | Delete behavior | Blocked if |
|---|---|---|
| Account | `is_active = false` (soft delete) | Account has linked transactions — must soft delete, not hard delete |
| FinanceCategory | `is_active = false` (soft delete) | Category referenced by transactions — must soft delete, not hard delete |
| Transaction | `is_deleted = true` (soft delete) | Never hard-deleted in normal operation |
| ImportBatch | No delete endpoint | Audit records are permanent |

Soft-deleted records are excluded from all list endpoints by default. No endpoint exposes deleted records to the client.

**Open decision**: Whether to support a "restore" operation for soft-deleted accounts or categories. Not in M13 scope; flag for later.

---

## 8. Linking Rules

### 8.1 Transfer pair

A transfer creates two Transaction rows simultaneously:
- Row A: `direction=expense, purpose=transfer, account_id=source_account`
- Row B: `direction=income, purpose=transfer, account_id=destination_account`
- Row A `linked_transaction_id` = Row B `id`
- Row B `linked_transaction_id` = Row A `id`

**Validation rules:**
- Both rows must have the same `amount`.
- Both rows must have the same `transaction_date`.
- Both rows must exist — a transfer is invalid with only one leg.
- The API creates both rows atomically. If either insert fails, both are rolled back.
- Deleting one leg of a transfer soft-deletes both legs.

### 8.2 Reimbursement link

- The original reimbursable expense row has `purpose=reimbursable`, `status=pending`, `linked_transaction_id=null` at creation.
- When reimbursement is received, a new income transaction is created with `purpose=reimbursable`, `status=settled`, `linked_transaction_id` = the original expense `id`.
- The original expense `status` is updated to `reimbursed`.
- The link is one-directional in the data (`linked_transaction_id` on the income row points to the expense). The expense row does not store a back-reference; the relationship is found by querying `WHERE linked_transaction_id = expense.id`.

---

## 9. Import Deduplication

`external_id` uniqueness is scoped to all transactions (single-user system). When importing:

1. For each source row with a non-null `external_id`: query `SELECT id FROM transactions WHERE external_id = ?`.
2. If found: skip this row, log as duplicate.
3. If not found: insert as new transaction.

Rows without `external_id` in the source are imported without deduplication. The Owner is warned in the preview response about rows lacking `external_id`.

---

## 10. Entity: ImportBatch

**Table name**: `import_batches`

| Field | Type | Required | Nullable | Notes |
|---|---|---|---|---|
| `id` | integer (PK, autoincrement) | yes | no | |
| `filename` | string(255) | yes | no | Original filename of the uploaded file |
| `total_rows` | integer | yes | no | Total rows parsed from source |
| `inserted_rows` | integer | yes | no | Rows successfully inserted |
| `skipped_rows` | integer | yes | no | Rows skipped due to duplication |
| `error_rows` | integer | yes | no | Rows that failed validation |
| `account_id` | integer (FK → accounts.id) | yes | no | Target account for this import |
| `notes` | text | no | yes | Optional Owner note about this import |
| `created_at` | datetime | yes | no | UTC — timestamp of commit |

**Indexes**:
- PK on `id`
- Index on `created_at` — for batch list ordering

ImportBatch rows are never deleted. They form a permanent audit log.
