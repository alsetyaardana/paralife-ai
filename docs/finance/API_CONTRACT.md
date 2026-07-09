# Finance API Contract

Created: 2026-06-29
Last updated: 2026-06-29 (M13 finalized)
Branch: feature/web-redesign-prep
Status: Finalized — 19 endpoints defined

---

## Global Conventions

### Base path

All Finance endpoints are under `/api/ardfinance/`. This is a separate router from the main API.

### Authentication

Every Finance endpoint requires a valid session. Two dependency levels are used (matching the rest of the backend):

| Dependency | When used | How |
|---|---|---|
| `get_auth_context` | Read endpoints (GET) | Session cookie `paralife_session` must be present and valid. Returns `401` if missing or expired. |
| `require_csrf` | Write endpoints (POST, PUT, DELETE) | Session cookie **plus** `X-CSRF-Token` header matching the session's `csrf_token`. Returns `403` if token missing or invalid. |

The `csrf_token` for the current session is returned by `GET /api/bootstrap` in the `csrf_token` field. Finance does not add to bootstrap, so the client must have obtained the CSRF token from a prior bootstrap call or login response.

### Error response shape

FastAPI's default HTTPException shape:

```json
{
  "detail": "Human-readable error message"
}
```

All error responses follow this shape. Status codes and messages are listed per endpoint below.

### Date and time formats

| Type | Format | Example |
|---|---|---|
| Date | ISO 8601 `YYYY-MM-DD` | `"2026-06-15"` |
| Datetime | ISO 8601 with UTC offset | `"2026-06-29T08:30:00Z"` |
| Amount | Integer IDR | `150000` |

Amounts are **never** decimal and **never** a string. Always integer IDR.

### Pagination

List endpoints that support pagination use query parameters:

| Parameter | Type | Default | Description |
|---|---|---|---|
| `page` | integer | `1` | 1-indexed page number |
| `page_size` | integer | `50` | Items per page, max 200 |

Paginated responses include a `pagination` object:

```json
{
  "items": [...],
  "pagination": {
    "page": 1,
    "page_size": 50,
    "total": 142,
    "total_pages": 3
  }
}
```

---

## Accounts

### GET /api/ardfinance/accounts/

List all active accounts for the authenticated user.

**Auth**: `get_auth_context` (session cookie)

**Request**: No body. No query parameters.

**Response 200**:

```json
[
  {
    "id": 1,
    "name": "BCA Savings",
    "account_type": "savings",
    "currency": "IDR",
    "initial_balance": 0,
    "color": "#1a73e8",
    "is_active": true,
    "sort_order": 0,
    "balance": 4500000,
    "created_at": "2026-06-29T08:00:00Z",
    "updated_at": "2026-06-29T08:00:00Z"
  }
]
```

`balance` is computed: `initial_balance + sum(income WHERE status IN ('settled','reimbursed')) - sum(expense WHERE status IN ('settled','reimbursed'))`. `pending` transactions do not affect balance.

**Errors**: None beyond auth.

---

### POST /api/ardfinance/accounts/

Create a new account.

**Auth**: `require_csrf` (session cookie + `X-CSRF-Token` header)

**Request body**:

```json
{
  "name": "GoPay",
  "account_type": "e_wallet",
  "currency": "IDR",
  "initial_balance": 100000,
  "color": "#00ADE8",
  "sort_order": 1
}
```

| Field | Type | Required | Validation |
|---|---|---|---|
| `name` | string | yes | 1–160 chars |
| `account_type` | string | yes | One of: `checking`, `savings`, `e_wallet`, `credit_card`, `cash`, `investment` |
| `currency` | string | no | Default `"IDR"`. 1–10 chars. |
| `initial_balance` | integer | no | Default `0`. Must be >= 0. |
| `color` | string | no | 0–20 chars. Nullable. |
| `sort_order` | integer | no | Default `0`. |

**Response 201**: Same shape as the GET list item (single account object with computed `balance`).

**Errors**:

| Code | When |
|---|---|
| 400 | Invalid `account_type` value |
| 400 | `initial_balance` is negative |
| 422 | Missing required fields or type mismatch |

---

### GET /api/ardfinance/accounts/{id}/

Get account detail including computed balance.

**Auth**: `get_auth_context`

**Path parameter**: `id` — account ID (integer)

**Response 200**: Same shape as GET list item.

**Errors**:

| Code | When |
|---|---|
| 404 | Account not found or `is_active = false` |

---

### PUT /api/ardfinance/accounts/{id}/

Update an account.

**Auth**: `require_csrf`

**Request body**: Same fields as POST. All fields optional — only provided fields are updated.

```json
{
  "name": "BCA Tabungan",
  "color": "#0050ff"
}
```

**Response 200**: Updated account object.

**Errors**:

| Code | When |
|---|---|
| 400 | Invalid `account_type` value |
| 404 | Account not found or archived |

---

### DELETE /api/ardfinance/accounts/{id}/

Archive (soft delete) an account. Sets `is_active = false`.

**Auth**: `require_csrf`

**Behavior**: Always soft-deletes. Hard delete is never permitted if the account has linked transactions. If the account has no transactions, soft delete still applies (consistent behavior).

**Response 200**:

```json
{ "detail": "Account archived" }
```

**Errors**:

| Code | When |
|---|---|
| 404 | Account not found or already archived |

---

## Categories

### GET /api/ardfinance/categories/

List active finance categories.

**Auth**: `get_auth_context`

**Query parameters**:

| Parameter | Type | Required | Description |
|---|---|---|---|
| `direction` | string | no | Filter by direction: `income`, `expense`, or `both`. If omitted, returns all active categories. |

**Response 200**:

```json
[
  {
    "id": 3,
    "name": "Food",
    "direction": "expense",
    "color": "#f57c00",
    "sort_order": 0,
    "is_active": true,
    "created_at": "2026-06-29T08:00:00Z"
  }
]
```

---

### POST /api/ardfinance/categories/

Create a new finance category.

**Auth**: `require_csrf`

**Request body**:

```json
{
  "name": "Transport",
  "direction": "expense",
  "color": "#0288d1",
  "sort_order": 1
}
```

| Field | Type | Required | Validation |
|---|---|---|---|
| `name` | string | yes | 1–120 chars. Must be unique (case-insensitive). |
| `direction` | string | yes | One of: `income`, `expense`, `both` |
| `color` | string | no | 0–20 chars. Nullable. |
| `sort_order` | integer | no | Default `0` |

**Response 201**: Created category object.

**Errors**:

| Code | When |
|---|---|
| 400 | Invalid `direction` value |
| 409 | A category with the same `name` already exists |

---

### PUT /api/ardfinance/categories/{id}/

Update a finance category.

**Auth**: `require_csrf`

**Request body**: Same optional fields as POST.

**Response 200**: Updated category object.

**Errors**:

| Code | When |
|---|---|
| 400 | Invalid `direction` value |
| 404 | Category not found or archived |
| 409 | Name conflicts with an existing category |

---

### DELETE /api/ardfinance/categories/{id}/

Archive (soft delete) a category. Sets `is_active = false`.

**Auth**: `require_csrf`

**Behavior**: Soft delete only. Transactions that reference this category retain their `category_id` FK; the category is simply hidden from future selection.

**Response 200**:

```json
{ "detail": "Category archived" }
```

**Errors**:

| Code | When |
|---|---|
| 404 | Category not found or already archived |

---

## Transactions

### GET /api/ardfinance/transactions/

List transactions with filters and pagination.

**Auth**: `get_auth_context`

**Query parameters**:

| Parameter | Type | Required | Description |
|---|---|---|---|
| `account_id` | integer | no | Filter by account |
| `direction` | string | no | `income` or `expense` |
| `purpose` | string | no | `personal`, `reimbursable`, `transfer`, `adjustment` |
| `status` | string | no | `settled`, `pending`, `reimbursed`, `cancelled` |
| `category_id` | integer | no | Filter by category |
| `date_from` | date | no | ISO `YYYY-MM-DD`. Inclusive lower bound on `transaction_date`. |
| `date_to` | date | no | ISO `YYYY-MM-DD`. Inclusive upper bound on `transaction_date`. |
| `page` | integer | no | Default `1` |
| `page_size` | integer | no | Default `50`, max `200` |

Soft-deleted transactions (`is_deleted = true`) are always excluded.

**Response 200**:

```json
{
  "items": [
    {
      "id": 42,
      "account_id": 1,
      "account_name": "BCA Savings",
      "category_id": 3,
      "category_name": "Food",
      "direction": "expense",
      "purpose": "personal",
      "status": "settled",
      "amount": 45000,
      "transaction_date": "2026-06-15",
      "description": "Lunch",
      "counterparty": "Warteg Bahari",
      "linked_transaction_id": null,
      "external_id": null,
      "created_at": "2026-06-29T08:00:00Z",
      "updated_at": "2026-06-29T08:00:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "page_size": 50,
    "total": 142,
    "total_pages": 3
  }
}
```

`account_name` and `category_name` are denormalized for display convenience.

---

### POST /api/ardfinance/transactions/

Create a transaction. For transfers, this endpoint creates both legs atomically.

**Auth**: `require_csrf`

**Request body (non-transfer)**:

```json
{
  "account_id": 1,
  "category_id": 3,
  "direction": "expense",
  "purpose": "personal",
  "status": "settled",
  "amount": 45000,
  "transaction_date": "2026-06-15",
  "description": "Lunch",
  "counterparty": "Warteg Bahari"
}
```

**Request body (transfer)**: Use `purpose=transfer` and supply `transfer_to_account_id` as an extra field:

```json
{
  "account_id": 1,
  "direction": "expense",
  "purpose": "transfer",
  "status": "settled",
  "amount": 500000,
  "transaction_date": "2026-06-15",
  "description": "Transfer ke GoPay",
  "transfer_to_account_id": 2
}
```

When `purpose=transfer`, the backend creates two rows atomically:
- Row A: `direction=expense` on `account_id`
- Row B: `direction=income` on `transfer_to_account_id`
Both rows are linked via `linked_transaction_id`.

| Field | Type | Required | Validation |
|---|---|---|---|
| `account_id` | integer | yes | Must reference an active account |
| `category_id` | integer | no | Must reference an active category; nullable |
| `direction` | string | yes | `income` or `expense` |
| `purpose` | string | yes | `personal`, `reimbursable`, `transfer`, `adjustment` |
| `status` | string | yes | `settled`, `pending`, `reimbursed`, `cancelled` |
| `amount` | integer | yes | > 0 |
| `transaction_date` | date | yes | ISO `YYYY-MM-DD` |
| `description` | string | yes | 1–240 chars |
| `counterparty` | string | no | 0–160 chars; nullable |
| `transfer_to_account_id` | integer | only if purpose=transfer | Must reference an active account; must differ from `account_id` |

**Response 201**:

For non-transfer: single transaction object (same shape as list item, without pagination wrapper).

For transfer:

```json
{
  "source": { /* expense transaction object */ },
  "destination": { /* income transaction object */ }
}
```

**Errors**:

| Code | When |
|---|---|
| 400 | `amount` is zero or negative |
| 400 | `purpose=transfer` but `transfer_to_account_id` missing |
| 400 | `transfer_to_account_id` equals `account_id` (same account) |
| 400 | Invalid `direction`, `purpose`, or `status` enum value |
| 404 | `account_id` not found or archived |
| 404 | `category_id` not found or archived |
| 404 | `transfer_to_account_id` not found or archived |

---

### GET /api/ardfinance/transactions/{id}/

Get transaction detail.

**Auth**: `get_auth_context`

**Response 200**: Single transaction object (same shape as list item). If `linked_transaction_id` is not null, the response also includes a `linked_transaction` object with the linked row's summary (`id`, `direction`, `purpose`, `status`, `amount`, `account_id`, `account_name`).

**Errors**:

| Code | When |
|---|---|
| 404 | Transaction not found or soft-deleted |

---

### PUT /api/ardfinance/transactions/{id}/

Update a transaction. All fields are optional — only provided fields are updated.

**Auth**: `require_csrf`

**Request body**: Same optional fields as POST (excluding `transfer_to_account_id` — transfer restructuring is not supported via PUT; delete and recreate instead).

**Status transition rules** (enforced at application layer):

| From | Allowed transitions |
|---|---|
| `pending` | → `settled`, `cancelled` |
| `settled` | → `cancelled` |
| `reimbursed` | → no change (immutable once reimbursed) |
| `cancelled` | → no change (immutable once cancelled) |

**Response 200**: Updated transaction object.

**Errors**:

| Code | When |
|---|---|
| 400 | Invalid status transition |
| 400 | Attempt to change `purpose` of a transfer transaction |
| 404 | Transaction not found or soft-deleted |
| 409 | Transaction is linked (transfer or reimbursement) and the update would break the link integrity |

---

### DELETE /api/ardfinance/transactions/{id}/

Soft delete a transaction. Sets `is_deleted = true`.

**Auth**: `require_csrf`

**Behavior**:
- If the transaction is a transfer leg (`purpose=transfer`), both legs are soft-deleted atomically.
- If the transaction is a reimbursement income row (`purpose=reimbursable, direction=income`), the linked original expense row is updated back to `status=pending` (reimbursement is reversed).
- For all other transactions, only the target row is soft-deleted.

**Response 200**:

```json
{ "detail": "Transaction deleted" }
```

**Errors**:

| Code | When |
|---|---|
| 404 | Transaction not found or already deleted |

---

## Summary

### GET /api/ardfinance/summary/

Get income/expense summary for a period, with optional per-category breakdown.

**Auth**: `get_auth_context`

**Query parameters**:

| Parameter | Type | Required | Description |
|---|---|---|---|
| `month` | string | yes | `YYYY-MM` format. The calendar month to summarize. |
| `account_id` | integer | no | Scope summary to a single account. If omitted, summarizes across all accounts. |

**Response 200**:

```json
{
  "month": "2026-06",
  "account_id": null,
  "total_income": 8000000,
  "total_expense": 3450000,
  "net": 4550000,
  "outstanding_receivables": 200000,
  "by_category": [
    {
      "category_id": 3,
      "category_name": "Food",
      "direction": "expense",
      "total": 950000
    },
    {
      "category_id": 7,
      "category_name": "Salary",
      "direction": "income",
      "total": 8000000
    }
  ]
}
```

**Notes**:
- `total_income` and `total_expense` include only `settled` and `reimbursed` transactions. `pending` is excluded from both totals.
- `outstanding_receivables` = sum of `amount` for transactions with `purpose=reimbursable` and `status=pending` in the period. This surfaces money that was spent but not yet reimbursed, without inflating income or net.
- Transfer transactions (`purpose=transfer`) are excluded from all totals — transfers are movements between accounts, not income or expense.
- `net` = `total_income` - `total_expense`.
- `by_category` includes a row for each category that has at least one matching non-transfer transaction in the period. Uncategorized transactions (null `category_id`) appear as `{ "category_id": null, "category_name": null, ... }`.

**Errors**:

| Code | When |
|---|---|
| 400 | `month` is not a valid `YYYY-MM` string |
| 404 | `account_id` not found or archived |

---

## Import

### POST /api/ardfinance/import/preview/

Parse and preview an import payload. No database writes occur.

**Auth**: `require_csrf`

**Request body option A — JSON rows**:

```json
{
  "account_id": 1,
  "rows": [
    {
      "uuid": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "date": "2026-05-15",
      "type": "EXPENSE",
      "flow_type": "REAL",
      "category": "Food",
      "amount": 45000,
      "description": "Lunch"
    }
  ]
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `account_id` | integer | yes | Target account for all imported transactions |
| `rows` | array | yes | Array of raw source rows. 1–5000 rows per call. |
| `rows[].uuid` | string | no | Source UUID for deduplication; maps to `external_id` |
| `rows[].date` | string | yes | Date string (ISO or DD/MM/YYYY) |
| `rows[].type` | string | yes | `EXPENSE` or `INCOME` |
| `rows[].flow_type` | string | yes | `REAL` or `CASHFLOW` |
| `rows[].category` | string | no | Category name (lookup or create) |
| `rows[].amount` | number or string | yes | IDR amount — parsed to integer |
| `rows[].description` | string | no | Free text |

**Request body option B — multipart file upload**:

Use `multipart/form-data` when importing from the web UI.

| Field | Type | Required | Description |
|---|---|---|---|
| `account_id` | integer | yes | Target account for all imported transactions |
| `file` | file | yes | CSV, XLSX, or XLSM file. XLSX import reads sheet `finance_import` when present; otherwise it reads the first sheet. |

Uploaded files must use the same row headers accepted by JSON rows, for example:

```csv
external_id,transaction_date,direction,amount,description,category,flow_type,purpose,status
june2026-bca-row001,2026-06-01,expense,10000,BIAYA ADM,financial_fees,REAL,personal,settled
```

**Response 200**:

```json
{
  "account_id": 1,
  "total_rows": 3,
  "preview_rows": [
    {
      "source_index": 0,
      "external_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "transaction_date": "2026-05-15",
      "direction": "expense",
      "purpose": "personal",
      "proposed_status": "settled",
      "amount": 45000,
      "description": "Lunch",
      "category_name": "Food",
      "category_id": 3,
      "category_is_new": false,
      "is_duplicate": false,
      "is_cashflow": false,
      "warnings": []
    },
    {
      "source_index": 1,
      "external_id": null,
      "transaction_date": "2026-04-10",
      "direction": "expense",
      "purpose": "reimbursable",
      "proposed_status": "pending",
      "amount": 200000,
      "description": "Client dinner",
      "category_name": "Entertainment",
      "category_id": null,
      "category_is_new": true,
      "is_duplicate": false,
      "is_cashflow": true,
      "warnings": ["CASHFLOW row: verify status before committing", "No external_id: deduplication not guaranteed"]
    }
  ],
  "summary": {
    "to_insert": 2,
    "duplicates": 0,
    "cashflow_rows": 1,
    "new_categories": ["Entertainment"],
    "rows_without_external_id": 1
  }
}
```

**Key response fields**:
- `is_cashflow: true` — this row came from `flow_type=CASHFLOW`; status must be reviewed.
- `proposed_status` — the server's default mapping; the client may override this for each `is_cashflow` row in the commit request.
- `is_duplicate: true` — a transaction with the same `external_id` already exists; this row will be skipped on commit.
- `category_is_new: true` — a new FinanceCategory will be created on commit.
- `warnings` — non-fatal issues the Owner should review.

**Errors**:

| Code | When |
|---|---|
| 400 | `account_id` not found or archived |
| 400 | `rows` is empty or exceeds 5000 |
| 400 | A row has an invalid `type` or `flow_type` value |
| 422 | Missing required fields in request body |

---

### POST /api/ardfinance/import/commit/

Commit the previewed rows to the database. This is the write step.

**Auth**: `require_csrf`

**Request body**:

```json
{
  "account_id": 1,
  "rows": [
    {
      "source_index": 0,
      "external_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
      "transaction_date": "2026-05-15",
      "direction": "expense",
      "purpose": "personal",
      "status": "settled",
      "amount": 45000,
      "description": "Lunch",
      "category_name": "Food"
    },
    {
      "source_index": 1,
      "external_id": null,
      "transaction_date": "2026-04-10",
      "direction": "expense",
      "purpose": "reimbursable",
      "status": "settled",
      "amount": 200000,
      "description": "Client dinner",
      "category_name": "Entertainment"
    }
  ],
  "notes": "May 2026 expense import"
}
```

The commit request is the finalized version of the preview rows, with the Owner's status corrections applied. The server does **not** re-derive `status` from `flow_type` — it trusts the submitted `status` value.

| Field | Type | Required | Description |
|---|---|---|---|
| `account_id` | integer | yes | Target account (must match preview) |
| `rows` | array | yes | Array of finalized rows |
| `rows[].source_index` | integer | yes | Index from preview response, for traceability |
| `rows[].external_id` | string | no | Used for deduplication check at commit time |
| `rows[].transaction_date` | date | yes | ISO `YYYY-MM-DD` |
| `rows[].direction` | string | yes | `income` or `expense` |
| `rows[].purpose` | string | yes | Enum value |
| `rows[].status` | string | yes | Explicitly set by the Owner in the preview UI |
| `rows[].amount` | integer | yes | Integer IDR > 0 |
| `rows[].description` | string | no | 0–240 chars |
| `rows[].category_name` | string | no | Used to lookup or create FinanceCategory |
| `notes` | string | no | Optional import batch note |

**Behavior**:
1. For each row: check `external_id` for duplicate — skip if found, log as skipped.
2. For each new `category_name` not found in `finance_categories`: create a new FinanceCategory row.
3. Insert non-duplicate rows as Transaction records.
4. Create an ImportBatch record with totals.
5. All inserts are wrapped in a single transaction — either all succeed or all roll back.

**Response 201**:

```json
{
  "batch_id": 7,
  "account_id": 1,
  "total_rows": 2,
  "inserted_rows": 2,
  "skipped_rows": 0,
  "error_rows": 0,
  "new_categories": ["Entertainment"],
  "created_at": "2026-06-29T08:30:00Z"
}
```

**Errors**:

| Code | When |
|---|---|
| 400 | `account_id` not found or archived |
| 400 | A row has an invalid enum value for `direction`, `purpose`, or `status` |
| 400 | A row's `amount` is zero or negative |
| 422 | Missing required row fields |

---

### GET /api/ardfinance/import/batches/

List import batches, most recent first.

**Auth**: `get_auth_context`

**Response 200**:

```json
[
  {
    "id": 7,
    "filename": "transactions_may2026.json",
    "account_id": 1,
    "account_name": "BCA Savings",
    "total_rows": 42,
    "inserted_rows": 40,
    "skipped_rows": 2,
    "error_rows": 0,
    "notes": "May 2026 expense import",
    "created_at": "2026-06-29T08:30:00Z"
  }
]
```

---

### GET /api/ardfinance/import/batches/{id}/

Get import batch detail. Row-level results are included.

**Auth**: `get_auth_context`

**Response 200**:

```json
{
  "id": 7,
  "filename": "transactions_may2026.json",
  "account_id": 1,
  "account_name": "BCA Savings",
  "total_rows": 42,
  "inserted_rows": 40,
  "skipped_rows": 2,
  "error_rows": 0,
  "notes": "May 2026 expense import",
  "created_at": "2026-06-29T08:30:00Z",
  "rows": [
    {
      "source_index": 0,
      "transaction_id": 101,
      "result": "inserted",
      "external_id": "a1b2c3d4-...",
      "transaction_date": "2026-05-15",
      "amount": 45000,
      "description": "Lunch"
    },
    {
      "source_index": 5,
      "transaction_id": null,
      "result": "skipped_duplicate",
      "external_id": "b2c3d4e5-...",
      "transaction_date": "2026-04-01",
      "amount": 200000,
      "description": "Client dinner"
    }
  ]
}
```

`result` values: `inserted`, `skipped_duplicate`, `error`.

**Errors**:

| Code | When |
|---|---|
| 404 | Batch not found |

---

## Status Code Reference

| Code | Meaning |
|---|---|
| 200 | Success (GET, PUT, DELETE) |
| 201 | Created (POST) |
| 400 | Bad request — invalid field value, business rule violation |
| 401 | Unauthenticated — session cookie missing or expired |
| 403 | CSRF token missing or invalid |
| 404 | Resource not found or soft-deleted |
| 409 | Conflict — e.g., duplicate category name |
| 422 | Validation error — missing required field or type mismatch (FastAPI default) |
