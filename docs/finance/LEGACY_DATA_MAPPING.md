# Legacy Data Mapping

Audit date: 2026-06-29
Branch: feature/android-stabilization (base for feature/web-redesign-prep)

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
- `source/data/paralife-ai.db` — the live SQLite database (runtime file, not tracked in git cleanly; `.db-shm` and `.db-wal` WAL files are present as untracked files)
- `scratch/m3-tests.db` — test database artifact from M3 testing

**No historical Finance data exists in the repository.** The Finance domain is greenfield.

---

## 2. Design Mockup Signal

The Android design mockups in `design/stitch/android/` suggest that Finance data will eventually need to be entered or imported. The following screens are present:

- `keuangan_paralife/` — Finance overview (account balances, recent transactions)
- `detail_transaksi_paralife/` — Transaction detail view
- `tambah_pengeluaran_paralife/` — Add expense form

These suggest the Owner may have personal finance data in an external source (bank app export, spreadsheet, manual log) that will need to be imported when Finance is built.

---

## 3. Expected Legacy Data Schema

When the Owner provides legacy finance data for import, the expected source format is a spreadsheet (Excel/CSV) with the following field pattern (inferred from the audit brief and typical personal finance exports):

| Legacy Field | Type | Notes |
|---|---|---|
| `uuid` | string | External unique ID, may be absent in manual exports |
| `date` | date string | Transaction date (YYYY-MM-DD or DD/MM/YYYY) |
| `flow_type` | string | `income`, `expense`, or `transfer` |
| `type` | string | Sub-type or category name (meaning TBD by Owner) |
| `category` | string | Category label (may overlap with `type`) |
| `amount` | numeric | Transaction amount (currency TBD — assumed IDR) |
| `description` | string | Free text description |

**Status**: These fields are from the audit brief specification. They have not been confirmed against actual source data. The Owner must provide sample data before import mapping can be finalized.

---

## 4. Field Mapping to Domain Model

Mapping from expected legacy fields to the proposed Finance domain models (see `docs/finance/FINANCE_DISCOVERY.md`):

### 4.1 Transaction mapping

| Legacy Field | Target Field | Target Model | Notes |
|---|---|---|---|
| `uuid` | `id` (UUID) | Transaction | Use as PK if present; generate UUID if absent |
| `date` | `transaction_date` | Transaction | Parse YYYY-MM-DD; handle DD/MM/YYYY variant |
| `flow_type` | `flow_type` | Transaction | Map: `income` → `income`, `expense` → `expense` |
| `flow_type = transfer` | — | Transfer | Route to Transfer model, not Transaction |
| `type` | TBD | TBD | Ambiguous — see Section 5 below |
| `category` | `category_id` | Transaction | Lookup or create FinanceCategory by name |
| `amount` | `amount` | Transaction | Convert to integer cents (×100 if decimal; IDR typically no decimal) |
| `description` | `description` | Transaction | Direct mapping, truncate to 240 chars |

### 4.2 Transfer mapping

When `flow_type = transfer`:

| Legacy Field | Target Field | Target Model | Notes |
|---|---|---|---|
| `date` | `transfer_date` | Transfer | |
| `amount` | `amount` | Transfer | Positive integer |
| `description` | `description` | Transfer | |
| `category` | — | Transfer | Transfers have no category; log if present |
| `type` | — | Transfer | May encode from_account/to_account; Owner clarification needed |

**Risk**: If the legacy data encodes transfer source/destination in the `type` or `description` field, parsing will require pattern matching. Account mapping cannot be automated without knowing the legacy account names.

---

## 5. Ambiguous Fields

### 5.1 `type` field

The `type` field meaning is marked **TBD** in the audit brief. Possible interpretations:

| Interpretation | Implication |
|---|---|
| Transaction sub-type (e.g., "groceries", "coffee") | Maps to FinanceCategory.name or a sub-category |
| Account type (e.g., "BCA", "GoPay") | Maps to Account.name — import needs account lookup |
| Activity type (e.g., "transfer", "recurring") | Metadata flag, not a category |
| Duplicate of `category` | One of the two fields may be redundant |

**Owner decision required**: What does `type` mean in the legacy data? Provide a sample row showing both `type` and `category` values.

### 5.2 Account assignment

The expected legacy schema has no `account` field. If transactions are not tagged with an account, they cannot be imported into the account-centric domain model without a default account assignment rule.

**Owner decision required**: How are accounts assigned during import? Options:
1. All legacy transactions → single "Default" account
2. Owner tags each row with account name before import
3. Import script infers account from `type` field (requires Owner to confirm mapping)

---

## 6. Normalization Needs

### 6.1 Category normalization

Legacy `category` values are likely free-text (e.g., "Makan siang", "makan", "Food", "food & drink"). These must be normalized before import:

1. Lowercase and trim all category values
2. Build a category map (legacy string → canonical FinanceCategory.id)
3. Allow Owner to review and approve the map before commit
4. Create FinanceCategory rows for unmapped values

### 6.2 Amount normalization

IDR amounts may be formatted as:
- `15000` (integer)
- `15.000` (thousands separator, dot)
- `15,000` (thousands separator, comma)
- `Rp 15.000` (currency prefix)

Import must strip currency symbols and separators, then parse to integer.

### 6.3 Date normalization

Common Indonesian date formats:
- `2026-06-29` (ISO, preferred)
- `29/06/2026` (DD/MM/YYYY)
- `29 Juni 2026` (Indonesian month name)
- `29-Jun-26` (abbreviated)

Import must detect format and convert to ISO date.

---

## 7. Deduplication Strategy

Since legacy data may be imported incrementally (e.g., monthly batch), deduplication is required to prevent duplicate transactions.

### Recommended deduplication key

If `uuid` is present and stable: use UUID as the deduplication key.

If `uuid` is absent: use a composite key:
- `(account_id, transaction_date, amount, description_normalized)`

Where `description_normalized` is lowercased, trimmed, whitespace-collapsed.

### Collision handling

On duplicate detected during import:
1. **Skip** — do not insert, log the duplicate row
2. **Update** — overwrite if changed (risky: may overwrite manual corrections)
3. **Flag** — insert with a `needs_review` flag (requires an extra column)

**Owner decision required**: Collision handling policy. Recommended: Skip + log.

---

## 8. Reconciliation Needs

After import, the following reconciliation checks should be performed:

1. **Account balance check**: Sum all imported transactions per account. Compare to known balances. Flag discrepancies.
2. **Transfer balance**: For each transfer, verify the amount is deducted from source and added to destination.
3. **Category coverage**: List all transactions with null category. Prompt Owner to categorize.
4. **Date range coverage**: Confirm no gaps in date range (missing months indicate incomplete data).
5. **Duplicate check**: Run deduplication query after import and report count.

---

## 9. Import Implementation Plan (When Data is Available)

1. **Define import endpoint**: `POST /api/ardfinance/import` — accepts multipart CSV/XLSX
2. **Dry-run mode**: Parse, validate, deduplicate, return preview of what would be inserted (do not commit)
3. **Confirm endpoint**: `POST /api/ardfinance/import/confirm` — commit after Owner approval
4. **Import log**: Store import session result (rows processed, skipped, inserted, errors) in a simple log table or JSON response
5. **Web UI**: File upload form with dry-run preview table before confirmation

**Prerequisites**:
- Account model and at least one Account record must exist before import
- FinanceCategory table must exist (categories created on-the-fly during import is acceptable for MVP)
- Owner must provide sample data for format validation before implementation

---

## 10. Open Decisions

| # | Decision | Blocking |
|---|---|---|
| 1 | What does the `type` field mean in legacy data? | Import field mapping |
| 2 | How are accounts assigned during import? | Import architecture |
| 3 | Collision handling policy (skip vs. update vs. flag)? | Import implementation |
| 4 | Will legacy data be provided before M12 implementation starts? | Implementation timing |
| 5 | Is `uuid` present and stable in legacy data? | Deduplication strategy |
| 6 | What is the currency and decimal convention? | Amount normalization |
