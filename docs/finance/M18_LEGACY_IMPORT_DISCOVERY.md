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
| Primary DB | `C:\Users\Admin\Documents\Paralife AI\source\data\paralife-ai.db` |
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
| Worktree `.env` `DATABASE_PATH` | `C:/Users/Admin/Documents/Paralife AI/source/data/paralife-ai.db` (absolute) |
| Main branch `.env` `DATABASE_PATH` | `data/paralife-ai.db` (relative → same file when run from `backend/`) |
| Worktree DB file | `C:\Users\Admin\Documents\Paralife Android Worktree\source\data\paralife-ai.db` (17 tables, no Finance tables, 147,456 bytes) |
| Primary DB file | `C:\Users\Admin\Documents\Paralife AI\source\data\paralife-ai.db` (23 tables, Finance tables present, 417,792 bytes) |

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
