# Finance Domain Discovery

Audit date: 2026-06-29
Last updated: 2026-06-29 (M13 decisions applied)
Branch: feature/web-redesign-prep

---

## 1. Current State

**Finance is not implemented.**

The `ardfinance` feature exists as a directory with a single stub file:

```
source/app/features/ardfinance/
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

**There are no Finance models in `source/app/models.py`.** No `Account`, `FinanceCategory`, `Transaction`, `ImportBatch`, or any finance-related table exists in the ORM.

**There is no Finance section in the Web client** (`app-v1.2.js`). No finance-related JS functions, no sidebar entry, no API calls to `/api/ardfinance/*`.

**There are no Finance test files** in `source/tests/`.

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

**Open decision**: Should balance calculation include `pending` transactions or only `settled`? See `docs/finance/FINANCE_DOMAIN.md` Section 4.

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
- `ensure_lightweight_migrations()` in `source/app/core/migrations.py` handles column additions only. New Finance tables will be created by `Base.metadata.create_all()` on startup after models are added — this works correctly for new tables.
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
| 1 | Balance calculation scope: settled only vs. settled + pending | Summary endpoint behavior |
| 2 | Soft delete vs. hard delete for Account and FinanceCategory | Delete endpoint behavior |
| 3 | Android Finance bootstrap strategy (dedicated endpoint vs. lazy per-screen) | Android implementation |
