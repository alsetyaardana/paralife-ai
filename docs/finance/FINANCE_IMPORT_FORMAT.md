# Finance Import Format

Status: CODE VERIFIED

Finance import accepts CSV/Excel files whose first row contains field names. The web import screen exposes `web/public/finance-import-sample.csv` as the downloadable sample. For Excel files, the importer reads sheet `finance_import` when present; otherwise it reads the first sheet.

## Recommended Columns

| Column | Required | Example | Notes |
|---|---:|---|---|
| `external_id` | No | `sample-20260701-food` | Used for duplicate detection. Keep stable when re-importing the same source file. |
| `transaction_date` | Yes | `2026-07-01` | ISO `YYYY-MM-DD`. Parser also accepts `date` and `DD/MM/YYYY`. |
| `direction` | Yes | `expense` | Accepted values: `income`, `expense`. Parser also accepts `type`. |
| `amount` | Yes | `45000` | Positive whole-rupiah integer. Do not use negative numbers for expenses. |
| `description` | No | `Makan siang` | Parser also accepts `note`. |
| `category` | No | `food_dining` | Parser also accepts `category_name`. For expenses, use the frozen taxonomy IDs below. Unknown categories are previewed as new categories. |
| `flow_type` | No | `REAL` | `REAL` maps to `personal`/`settled`; `CASHFLOW` maps to `reimbursable`/`pending` and requires owner review. |
| `purpose` | No | `personal` | Accepted values used by commit: `personal`, `reimbursable`, `transfer`. |
| `status` | No | `settled` | Accepted values used by commit: `pending`, `settled`, `cancelled`, `reimbursed`. |

## Notes

- Amount is always positive; transaction sign comes from `direction`.
- Use `flow_type=CASHFLOW`, `purpose=reimbursable`, and `status=pending` for reimbursable project spending.
- The account is selected in the web import screen, not in the file.

## Expense Taxonomy IDs

The current expense taxonomy is versioned in `docs/finance/expense_taxonomy_v1.json`. Use one of these IDs for expense rows:

- `housing`
- `bills_utilities`
- `food_dining`
- `transport`
- `shopping_personal`
- `health_wellness`
- `education_growth`
- `family_gifts_social`
- `travel_events`
- `work_business`
- `financial_fees`
- `others`

Income categories are not covered by this expense-only taxonomy. Leave `category` blank unless an income category already exists in the target Finance database.
