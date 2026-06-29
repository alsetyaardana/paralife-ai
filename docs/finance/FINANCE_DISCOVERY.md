# Finance Domain Discovery

Audit date: 2026-06-29
Branch: feature/android-stabilization (base for feature/web-redesign-prep)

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

**There are no Finance models in `source/app/models.py`.** No `Account`, `FinanceCategory`, `Transaction`, `Transfer`, or any finance-related table exists in the ORM.

**There is no Finance section in the Web client** (`app-v1.2.js`). No finance-related JS functions, no sidebar entry, no API calls to `/api/ardfinance/*`.

**There are no Finance test files** in `source/tests/`.

---

## 2. Design Artifacts

There are Android design mockups in `design/stitch/android/` that indicate Finance UI intent:

| Mockup | Path | Implied domain |
|---|---|---|
| `keuangan_paralife` | `design/stitch/android/keuangan_paralife/` | Finance summary/overview |
| `detail_transaksi_paralife` | `design/stitch/android/detail_transaksi_paralife/` | Transaction detail |
| `tambah_pengeluaran_paralife` | `design/stitch/android/tambah_pengeluaran_paralife/` | Add expense |

These suggest the following minimum domain: accounts, transactions (income/expense), and a summary view. Transfer is implied by typical personal finance models.

---

## 3. Existing Related Models (Adjacent Domain)

The closest existing model is `Category`:
```python
class Category(Base):
    __tablename__ = "categories"
    module: str  # "workspace" or (future) finance module
    name: str
    color: str
    sort_order: int
```

The `module` field already supports extension to a finance module. However, using this shared table for finance categories creates coupling. A dedicated `FinanceCategory` table is recommended.

---

## 4. Gap Analysis by Entity

### 4.1 Account

**Status**: Missing
**Purpose**: Represents a financial account (bank account, cash wallet, e-wallet, credit card).

**Required fields:**
| Field | Type | Notes |
|---|---|---|
| id | int (PK) | |
| name | str(160) | e.g., "BCA Savings", "GoPay", "Cash" |
| account_type | str(30) | checking, savings, e_wallet, credit_card, cash, investment |
| currency | str(10) | default "IDR" |
| initial_balance | Decimal/int | Balance at account creation |
| color | str(20) | UI color |
| is_active | bool | default True |
| sort_order | int | |
| created_at | datetime | |
| updated_at | datetime | |

**Missing endpoints:**
- `GET /api/ardfinance/accounts`
- `POST /api/ardfinance/accounts`
- `PUT /api/ardfinance/accounts/{id}`
- `DELETE /api/ardfinance/accounts/{id}`
- `GET /api/ardfinance/accounts/{id}/balance` — computed balance

**Open decision**: Should initial_balance be stored as an integer (cents) or as a Decimal? SQLite stores NUMERIC; recommend integer (cents in IDR, 0 decimal places for IDR) or Decimal for multi-currency.

---

### 4.2 Finance Category

**Status**: Missing
**Purpose**: Classifies transactions (e.g., Food, Transport, Salary, Freelance).

**Required fields:**
| Field | Type | Notes |
|---|---|---|
| id | int (PK) | |
| name | str(120) | |
| flow_type | str(10) | income, expense, or both |
| color | str(20) | |
| sort_order | int | |
| created_at | datetime | |

**Missing endpoints:**
- `GET /api/ardfinance/categories`
- `POST /api/ardfinance/categories`
- `PUT /api/ardfinance/categories/{id}`
- `DELETE /api/ardfinance/categories/{id}`

**Risk**: Do not reuse the existing `categories` table (module="ardfinance"). The existing `categories` table has a `module` field but its `name` uniqueness constraint is scoped to `(module, name)`. Coupling workspace categories and finance categories in one table creates confusion and shared sort_order semantics. Recommend a separate `finance_categories` table.

---

### 4.3 Transaction

**Status**: Missing
**Purpose**: A single financial event — income or expense against one account.

**Required fields:**
| Field | Type | Notes |
|---|---|---|
| id | int (PK) or UUID | UUID preferred for import deduplication |
| account_id | FK → accounts | |
| category_id | FK → finance_categories | nullable |
| flow_type | str(10) | income, expense |
| amount | int (cents) | always positive; sign determined by flow_type |
| description | str(240) | |
| transaction_date | date | |
| notes | text | optional detail |
| reference | str(100) | external reference (bank ref, receipt no) |
| created_at | datetime | |
| updated_at | datetime | |

**Missing endpoints:**
- `GET /api/ardfinance/transactions` — list with filters (account, category, date range, flow_type)
- `POST /api/ardfinance/transactions`
- `PUT /api/ardfinance/transactions/{id}`
- `DELETE /api/ardfinance/transactions/{id}`
- `GET /api/ardfinance/transactions/{id}`

**Missing for Android:**
- `GET /api/ardfinance/transactions?date=today` — today's transactions
- `POST /api/ardfinance/transactions` — quick add expense

---

### 4.4 Transfer

**Status**: Missing
**Purpose**: A movement of funds between two accounts (reduces source, increases destination). Not an income or expense.

**Option A — Separate Transfer model:**
| Field | Type | Notes |
|---|---|---|
| id | int (PK) | |
| from_account_id | FK → accounts | |
| to_account_id | FK → accounts | |
| amount | int (cents) | |
| description | str(240) | |
| transfer_date | date | |
| created_at | datetime | |

**Option B — Paired transactions:**
Two linked Transaction rows (one expense from source, one income to destination) with a shared `transfer_group_id`. More flexible but more complex.

**Owner decision required**: Use dedicated Transfer table (Option A) or paired transactions (Option B)?

Recommendation: Option A for simplicity in personal finance use case. Option B allows reusing the transaction list view without special casing, but complicates balance calculation.

---

### 4.5 Summary / Balance

**Status**: Missing
**Purpose**: Computed balance per account, and period summaries (monthly income/expense/net).

**Approach options:**
- Computed on-the-fly from transaction table (recommended for SQLite at personal scale)
- Materialized into a monthly_summary table (for performance at large data volumes)

**Required endpoints:**
- `GET /api/ardfinance/summary` — overall balances per account + period totals
- `GET /api/ardfinance/summary?period=2026-06` — monthly breakdown
- `GET /api/ardfinance/accounts/{id}/transactions` — per-account transaction history

---

### 4.6 Report

**Status**: Missing
**Purpose**: Aggregated views — spending by category, income vs expense trend, net worth over time.

**Required endpoints:**
- `GET /api/ardfinance/reports/by-category` — spending per category for period
- `GET /api/ardfinance/reports/trend` — monthly income/expense/net for last N months
- `GET /api/ardfinance/reports/net-worth` — account balances snapshot

Web-only scope. Android shows summary only.

---

### 4.7 Import

**Status**: Missing
**Purpose**: Bulk import of transactions from CSV/Excel (e.g., bank statement, existing spreadsheet data).

**Required:**
- `POST /api/ardfinance/import` — multipart upload of CSV/XLSX
- Server-side parsing, validation, deduplication by reference field or (account + date + amount + description)
- Preview before commit (dry-run mode)
- `POST /api/ardfinance/import/confirm` — commit after preview

Web-only scope. See `docs/finance/LEGACY_DATA_MAPPING.md` for field mapping.

---

## 5. Recommended Implementation Order

1. **FinanceCategory model + CRUD endpoints** — prerequisite for Transaction
2. **Account model + CRUD endpoints** — prerequisite for Transaction
3. **Transaction model + CRUD endpoints** — core domain
4. **Balance computation** — `GET /api/ardfinance/summary`
5. **Transfer model + CRUD** — separate from transaction
6. **Android Finance bootstrap** — add finance data to bootstrap or dedicated endpoint
7. **Web Finance UI** — account list, transaction list, add transaction, monthly summary
8. **Import endpoint** — after core CRUD is stable
9. **Reports** — after import and transaction history are populated

---

## 6. Bootstrap Integration

Android currently calls `GET /api/bootstrap` for all data. Finance data needs to be added.

**Options:**
1. Add finance data to existing bootstrap response — keeps Android simple but grows the payload
2. Separate `GET /api/ardfinance/bootstrap` — cleaner separation, requires Android to make an additional call
3. Add finance summary only to main bootstrap (account names + current balances), full data on demand

**Owner decision required**: Bootstrap integration strategy.

---

## 7. Migration Notes

- No existing Finance tables to migrate from. Schema is greenfield.
- `ensure_lightweight_migrations()` in `source/app/core/migrations.py` handles column additions only. New Finance tables will be created by `Base.metadata.create_all()` on startup after models are added — this works correctly for new tables.
- SQLite does not support multi-column foreign key constraints or decimal arithmetic natively. Amount should be stored as integer cents for IDR (no decimal places needed for IDR in practice).
- If `uuid` is used as PK for Transaction (for deduplication), note that SQLAlchemy maps UUID to `String(36)` on SQLite (as used for Attachment.id in the current codebase).
