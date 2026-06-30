# M18 Step 1 — Legacy Finance Import Discovery

Date: 2026-06-30
Branch: feature/web-redesign-prep
Step: Discovery, Normalization Dry Run, Reconciliation
Status: RECONCILIATION PENDING OWNER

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
- Primary DB: `source/data/paralife-ai.db` — **NOT touched**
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
| Primary DB path | `source/data/paralife-ai.db` |
| Hash before dry-run | `63dd9ba08a7407a0...` (SHA-256 prefix) |
| Hash after dry-run | `63dd9ba08a7407a0...` (SHA-256 prefix) |
| Unchanged | **YES** ✓ |
| Disposable DB used | `scratch/finance-import/disposable_dryrun2.db` |

---

## 11. Next Recommended Action

1. Owner reviews decisions 1–7 above
2. After decisions: update normalization adapter with confirmed category map and account_id
3. Re-run dry-run with real account_id against a copy of the production DB to test dedup behavior
4. Only after owner sign-off: proceed to M18 Step 2 (real import)

**Do not proceed to M18 Step 2 until all CRITICAL blockers are resolved and owner has confirmed all decisions.**
