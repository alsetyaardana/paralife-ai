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
