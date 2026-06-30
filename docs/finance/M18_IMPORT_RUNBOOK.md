# M18 Import Runbook

Branch: feature/web-redesign-prep
Status: DRAFT — DO NOT EXECUTE UNTIL OWNER DECISIONS RESOLVED

This runbook describes the real-import sequence for the legacy finance workbook.
It must NOT be executed until all conditions in "Pre-import Checklist" are met.

---

## Pre-import Checklist

Before executing any step below, confirm ALL of the following:

- [ ] Owner has specified the real target account_id (Paralife Finance account)
- [ ] Owner has filled in `cashflow-owner-review.csv` with decision per row
- [ ] `_parse_amount` fix is confirmed on the branch being deployed
- [ ] Full backend test suite passes (166/166)
- [ ] Primary DB backup exists and is verified
- [ ] Backend is running from the correct worktree (`feature/web-redesign-prep`)
- [ ] Finance API is accessible and auth is working

---

## Sequence

### Step 1 — Backup primary DB

```bash
cp source/data/paralife-ai.db source/data/paralife-ai.db.pre-legacy-import
sha256sum source/data/paralife-ai.db.pre-legacy-import
```

Record the hash. Do not proceed if the backup fails.

### Step 2 — Create target account (if it does not already exist)

Via the Finance UI or API, create (or confirm) the account:
- Name: as decided by owner
- Type: bank
- Currency: IDR
- Opening balance: 0 (or as decided — see discovery doc)

Record the account_id. This will replace the `Legacy Finance — Unassigned` placeholder.

### Step 3 — Apply CASHFLOW decisions

Update the import adapter to apply per-row decisions from `cashflow-owner-review.csv`:
- `pending_reimbursement` → purpose=reimbursable, status=pending
- `already_reimbursed` → purpose=reimbursable, status=settled
- `personal_expense` → purpose=personal, status=settled
- `exclude` → skip row from import batch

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
cp source/data/paralife-ai.db.pre-legacy-import source/data/paralife-ai.db
# Verify hash matches pre-import hash
sha256sum source/data/paralife-ai.db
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
