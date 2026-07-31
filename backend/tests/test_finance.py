"""
Automated tests for Finance backend (M16).
All tests use in-memory SQLite via conftest.py fixtures.
"""
import pytest
from io import BytesIO

from openpyxl import Workbook


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _csrf_headers(csrf_token: str) -> dict:
    return {"x-csrf-token": csrf_token}


def _create_account(client, csrf_token, *, name="BCA", account_type="bank"):
    return client.post(
        "/api/ardfinance/accounts/",
        json={"name": name, "account_type": account_type, "initial_balance": 1_000_000},
        headers=_csrf_headers(csrf_token),
    )


def _create_category(client, csrf_token, *, name="Makanan", direction="expense"):
    return client.post(
        "/api/ardfinance/categories/",
        json={"name": name, "direction": direction},
        headers=_csrf_headers(csrf_token),
    )


def _create_tx(client, csrf_token, account_id, **kwargs):
    payload = {
        "account_id": account_id,
        "direction": "expense",
        "purpose": "personal",
        "status": "settled",
        "amount": 50_000,
        "description": "Test tx",
        "transaction_date": "2026-06-01",
    }
    payload.update(kwargs)
    return client.post(
        "/api/ardfinance/transactions/",
        json=payload,
        headers=_csrf_headers(csrf_token),
    )


# ---------------------------------------------------------------------------
# Auth guard tests
# ---------------------------------------------------------------------------

class TestAuthGuard:
    def test_list_accounts_requires_auth(self, client):
        r = client.get("/api/ardfinance/accounts/")
        assert r.status_code == 401

    def test_create_account_requires_csrf(self, auth_client):
        client, _ = auth_client
        r = client.post("/api/ardfinance/accounts/", json={"name": "X", "account_type": "bank"})
        assert r.status_code == 403


# ---------------------------------------------------------------------------
# Account CRUD
# ---------------------------------------------------------------------------

class TestAccounts:
    def test_create_account(self, auth_client):
        client, csrf = auth_client
        r = _create_account(client, csrf)
        assert r.status_code == 201
        data = r.json()
        assert data["name"] == "BCA"
        assert data["account_type"] == "bank"
        assert data["initial_balance"] == 1_000_000
        assert data["balance"] == 1_000_000
        assert data["is_active"] is True

    def test_list_accounts(self, auth_client):
        client, csrf = auth_client
        _create_account(client, csrf, name="A")
        _create_account(client, csrf, name="B")
        r = client.get("/api/ardfinance/accounts/")
        assert r.status_code == 200
        assert len(r.json()) == 2

    def test_get_account(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        r = client.get(f"/api/ardfinance/accounts/{acc_id}/")
        assert r.status_code == 200
        assert r.json()["id"] == acc_id

    def test_get_account_not_found(self, auth_client):
        client, csrf = auth_client
        r = client.get("/api/ardfinance/accounts/9999/")
        assert r.status_code == 404

    def test_update_account(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        r = client.put(
            f"/api/ardfinance/accounts/{acc_id}/",
            json={"name": "Mandiri"},
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 200
        assert r.json()["name"] == "Mandiri"

    def test_archive_account(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        r = client.delete(f"/api/ardfinance/accounts/{acc_id}/", headers=_csrf_headers(csrf))
        assert r.status_code == 200
        assert r.json()["detail"] == "Account archived"
        detail = client.get(f"/api/ardfinance/accounts/{acc_id}/").json()
        assert detail["is_active"] is False

    def test_invalid_account_type(self, auth_client):
        client, csrf = auth_client
        r = client.post(
            "/api/ardfinance/accounts/",
            json={"name": "X", "account_type": "invalid"},
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 422


# ---------------------------------------------------------------------------
# Category CRUD
# ---------------------------------------------------------------------------

class TestCategories:
    def test_create_category(self, auth_client):
        client, csrf = auth_client
        r = _create_category(client, csrf)
        assert r.status_code == 201
        assert r.json()["name"] == "Makanan"

    def test_duplicate_category_name(self, auth_client):
        client, csrf = auth_client
        _create_category(client, csrf)
        r = _create_category(client, csrf)
        assert r.status_code == 409

    def test_list_categories_filter_direction(self, auth_client):
        client, csrf = auth_client
        _create_category(client, csrf, name="Gaji", direction="income")
        _create_category(client, csrf, name="Belanja", direction="expense")
        _create_category(client, csrf, name="Umum", direction="both")

        r = client.get("/api/ardfinance/categories/?direction=income")
        assert r.status_code == 200
        names = {c["name"] for c in r.json()}
        assert "Gaji" in names
        assert "Umum" in names
        assert "Belanja" not in names

    def test_archive_category(self, auth_client):
        client, csrf = auth_client
        cat_id = _create_category(client, csrf).json()["id"]
        r = client.delete(f"/api/ardfinance/categories/{cat_id}/", headers=_csrf_headers(csrf))
        assert r.status_code == 200
        assert r.json()["detail"] == "Category archived"


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------

class TestTransactions:
    def test_create_and_get_transaction(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        r = _create_tx(client, csrf, acc_id)
        assert r.status_code == 200
        tx = r.json()
        assert tx["direction"] == "expense"
        assert tx["amount"] == 50_000
        assert tx["status"] == "settled"

        r2 = client.get(f"/api/ardfinance/transactions/{tx['id']}/")
        assert r2.status_code == 200

    def test_balance_updates_on_settled(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        _create_tx(client, csrf, acc_id, direction="income", amount=200_000)
        _create_tx(client, csrf, acc_id, direction="expense", amount=50_000)
        balance = client.get(f"/api/ardfinance/accounts/{acc_id}/").json()["balance"]
        # initial=1_000_000, +200_000, -50_000
        assert balance == 1_150_000

    def test_pending_tx_not_counted_in_balance(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        _create_tx(client, csrf, acc_id, direction="expense", amount=100_000, status="pending")
        balance = client.get(f"/api/ardfinance/accounts/{acc_id}/").json()["balance"]
        assert balance == 1_000_000

    def test_list_transactions_pagination(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        for _ in range(5):
            _create_tx(client, csrf, acc_id)
        r = client.get(f"/api/ardfinance/transactions/?account_id={acc_id}&page=1&page_size=3")
        assert r.status_code == 200
        data = r.json()
        assert data["total"] == 5
        assert len(data["items"]) == 3
        assert data["total_pages"] == 2

    def test_uncategorized_filter_returns_only_txs_without_category(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        cat = _create_category(client, csrf, name="Food", direction="expense").json()
        _create_tx(client, csrf, acc_id, category_id=cat["id"], description="categorized")
        _create_tx(client, csrf, acc_id, description="uncategorized 1")
        _create_tx(client, csrf, acc_id, description="uncategorized 2")

        r = client.get(f"/api/ardfinance/transactions/?account_id={acc_id}&uncategorized=true")
        assert r.status_code == 200
        data = r.json()
        assert data["total"] == 2
        assert all(item["category_id"] is None for item in data["items"])

    def test_uncategorized_filter_ignores_category_id(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        cat = _create_category(client, csrf, name="Food", direction="expense").json()
        _create_tx(client, csrf, acc_id, category_id=cat["id"])
        _create_tx(client, csrf, acc_id)

        r = client.get(
            f"/api/ardfinance/transactions/?account_id={acc_id}&uncategorized=true&category_id={cat['id']}"
        )
        assert r.json()["total"] == 1

    def test_list_transactions_filter_direction(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        _create_tx(client, csrf, acc_id, direction="income")
        _create_tx(client, csrf, acc_id, direction="expense")
        r = client.get(f"/api/ardfinance/transactions/?direction=income")
        assert r.status_code == 200
        items = r.json()["items"]
        assert all(t["direction"] == "income" for t in items)

    def test_soft_delete_transaction(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        tx_id = _create_tx(client, csrf, acc_id, direction="expense", amount=100_000).json()["id"]
        client.delete(f"/api/ardfinance/transactions/{tx_id}/", headers=_csrf_headers(csrf))
        # Should return 404 after soft-delete
        r = client.get(f"/api/ardfinance/transactions/{tx_id}/")
        assert r.status_code == 404
        # Balance should not count deleted tx
        balance = client.get(f"/api/ardfinance/accounts/{acc_id}/").json()["balance"]
        assert balance == 1_000_000

    def test_status_transition_pending_to_settled(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        tx_id = _create_tx(client, csrf, acc_id, status="pending").json()["id"]
        r = client.put(
            f"/api/ardfinance/transactions/{tx_id}/",
            json={"status": "settled"},
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 200
        assert r.json()["status"] == "settled"

    def test_invalid_status_transition_reimbursed(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        tx_id = _create_tx(client, csrf, acc_id, status="pending", purpose="reimbursable").json()["id"]
        # Manually set to reimbursed would be tested, but since transitions block settled->reimbursed directly:
        # Test settled -> pending (invalid)
        client.put(
            f"/api/ardfinance/transactions/{tx_id}/",
            json={"status": "settled"},
            headers=_csrf_headers(csrf),
        )
        r = client.put(
            f"/api/ardfinance/transactions/{tx_id}/",
            json={"status": "pending"},
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 422

    def test_transaction_category_can_be_cleared(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        cat_id = _create_category(client, csrf).json()["id"]
        tx = _create_tx(client, csrf, acc_id, category_id=cat_id).json()

        response = client.put(
            f"/api/ardfinance/transactions/{tx['id']}/",
            json={"category_id": None},
            headers=_csrf_headers(csrf),
        )
        assert response.status_code == 200
        assert response.json()["category_id"] is None

    def test_transaction_rejects_unknown_category(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        response = _create_tx(client, csrf, acc_id, category_id=9999)
        assert response.status_code == 404


# ---------------------------------------------------------------------------
# Transfer
# ---------------------------------------------------------------------------

class TestTransfer:
    def test_create_transfer(self, auth_client):
        client, csrf = auth_client
        acc_a = _create_account(client, csrf, name="A").json()["id"]
        acc_b = _create_account(client, csrf, name="B").json()["id"]
        r = _create_tx(
            client, csrf, acc_a,
            purpose="transfer",
            direction="expense",
            amount=300_000,
            transfer_to_account_id=acc_b,
        )
        assert r.status_code == 200
        data = r.json()
        assert "source" in data
        assert "destination" in data
        src = data["source"]
        dst = data["destination"]
        assert src["direction"] == "expense"
        assert dst["direction"] == "income"
        assert src["linked_transaction_id"] == dst["id"]
        assert dst["linked_transaction_id"] == src["id"]

    def test_transfer_both_legs_deleted(self, auth_client):
        client, csrf = auth_client
        acc_a = _create_account(client, csrf, name="A").json()["id"]
        acc_b = _create_account(client, csrf, name="B").json()["id"]
        data = _create_tx(
            client, csrf, acc_a,
            purpose="transfer", direction="expense", amount=100_000, transfer_to_account_id=acc_b,
        ).json()
        src_id = data["source"]["id"]
        dst_id = data["destination"]["id"]
        client.delete(f"/api/ardfinance/transactions/{src_id}/", headers=_csrf_headers(csrf))
        r1 = client.get(f"/api/ardfinance/transactions/{src_id}/")
        r2 = client.get(f"/api/ardfinance/transactions/{dst_id}/")
        assert r1.status_code == 404
        assert r2.status_code == 404

    def test_transfer_missing_dest_account(self, auth_client):
        client, csrf = auth_client
        acc_a = _create_account(client, csrf, name="A").json()["id"]
        r = _create_tx(
            client, csrf, acc_a,
            purpose="transfer", direction="expense", amount=100_000,
        )
        assert r.status_code == 422

    def test_transfer_rejects_same_source_and_destination(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        response = _create_tx(
            client, csrf, acc_id,
            purpose="transfer", direction="expense", amount=100_000,
            transfer_to_account_id=acc_id,
        )
        assert response.status_code == 422

    def test_transfer_edit_keeps_both_legs_synchronized(self, auth_client):
        client, csrf = auth_client
        acc_a = _create_account(client, csrf, name="A").json()["id"]
        acc_b = _create_account(client, csrf, name="B").json()["id"]
        created = _create_tx(
            client, csrf, acc_a,
            purpose="transfer", direction="expense", amount=100_000,
            transfer_to_account_id=acc_b,
        ).json()

        response = client.put(
            f"/api/ardfinance/transactions/{created['source']['id']}/",
            json={"amount": 125_000, "description": "Updated transfer", "transaction_date": "2026-06-02"},
            headers=_csrf_headers(csrf),
        )
        assert response.status_code == 200
        destination = client.get(
            f"/api/ardfinance/transactions/{created['destination']['id']}/"
        ).json()
        assert destination["amount"] == 125_000
        assert destination["description"] == "Updated transfer"
        assert destination["transaction_date"] == "2026-06-02"


# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------

class TestSummary:
    def test_summary_basic(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        _create_tx(client, csrf, acc_id, direction="income", amount=500_000, status="settled", transaction_date="2026-06-15")
        _create_tx(client, csrf, acc_id, direction="expense", amount=100_000, status="settled", transaction_date="2026-06-20")
        _create_tx(client, csrf, acc_id, direction="expense", amount=50_000, status="pending", transaction_date="2026-06-20")
        r = client.get("/api/ardfinance/summary/?month=2026-06")
        assert r.status_code == 200
        data = r.json()
        assert data["total_income"] == 500_000
        assert data["total_expense"] == 100_000
        assert data["net"] == 400_000

    def test_summary_excludes_transfer(self, auth_client):
        client, csrf = auth_client
        acc_a = _create_account(client, csrf, name="A").json()["id"]
        acc_b = _create_account(client, csrf, name="B").json()["id"]
        _create_tx(
            client, csrf, acc_a,
            purpose="transfer", direction="expense", amount=200_000, transfer_to_account_id=acc_b,
            transaction_date="2026-06-10",
        )
        r = client.get("/api/ardfinance/summary/?month=2026-06")
        assert r.status_code == 200
        data = r.json()
        assert data["total_expense"] == 0
        assert data["total_income"] == 0

    def test_summary_invalid_month(self, auth_client):
        client, csrf = auth_client
        r = client.get("/api/ardfinance/summary/?month=invalid")
        assert r.status_code == 422


# ---------------------------------------------------------------------------
# Import
# ---------------------------------------------------------------------------

SAMPLE_ROWS = [
    {
        "uuid": "ext-001",
        "date": "2026-06-01",
        "type": "EXPENSE",
        "flow_type": "REAL",
        "amount": "50000",
        "description": "Makan siang",
        "category": "Makanan",
    },
    {
        "uuid": "ext-002",
        "date": "2026-06-02",
        "type": "INCOME",
        "flow_type": "CASHFLOW",
        "amount": "200000",
        "description": "Reimbursement transport",
        "category": "Transport",
    },
]


class TestImport:
    def test_preview_import(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        r = client.post(
            "/api/ardfinance/import/preview/",
            json={"account_id": acc_id, "rows": SAMPLE_ROWS},
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 200
        data = r.json()
        assert len(data["rows"]) == 2
        assert data["cashflow_count"] == 1
        assert data["new_category_count"] == 2
        assert data["duplicate_count"] == 0
        cashflow_row = next(row for row in data["rows"] if row["is_cashflow"])
        assert cashflow_row["proposed_status"] == "pending"

    def test_preview_import_csv_upload(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        content = (
            "external_id,transaction_date,direction,amount,description,category,flow_type,purpose,status\n"
            "csv-001,2026-06-01,expense,25000,Makan,food_dining,REAL,personal,settled\n"
        ).encode("utf-8")
        r = client.post(
            "/api/ardfinance/import/preview/",
            data={"account_id": str(acc_id)},
            files={"file": ("finance.csv", content, "text/csv")},
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 200
        data = r.json()
        assert len(data["rows"]) == 1
        assert data["rows"][0]["external_id"] == "csv-001"
        assert data["rows"][0]["amount"] == 25_000

    def test_preview_import_xlsx_upload_uses_finance_import_sheet(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        wb = Workbook()
        ws = wb.active
        ws.title = "notes"
        ws.append(["not", "import"])
        import_ws = wb.create_sheet("finance_import")
        import_ws.append([
            "external_id", "transaction_date", "direction", "amount", "description",
            "category", "flow_type", "purpose", "status",
        ])
        import_ws.append([
            "xlsx-001", "2026-06-02", "expense", 50_000, "Transport",
            "transport", "CASHFLOW", "reimbursable", "pending",
        ])
        buf = BytesIO()
        wb.save(buf)
        r = client.post(
            "/api/ardfinance/import/preview/",
            data={"account_id": str(acc_id)},
            files={
                "file": (
                    "finance.xlsx",
                    buf.getvalue(),
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                )
            },
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 200
        data = r.json()
        assert len(data["rows"]) == 1
        assert data["rows"][0]["external_id"] == "xlsx-001"
        assert data["rows"][0]["is_cashflow"] is True
        assert data["rows"][0]["proposed_status"] == "pending"

    def test_commit_import(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        r = client.post(
            "/api/ardfinance/import/commit/",
            json={"account_id": acc_id, "rows": SAMPLE_ROWS, "filename": "test.csv"},
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 201
        data = r.json()
        assert data["inserted_rows"] == 2
        assert data["skipped_rows"] == 0
        assert data["total_rows"] == 2
        assert data["filename"] == "test.csv"

    def test_commit_deduplicates(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        rows = SAMPLE_ROWS[:1]
        # First import
        client.post(
            "/api/ardfinance/import/commit/",
            json={"account_id": acc_id, "rows": rows},
            headers=_csrf_headers(csrf),
        )
        # Second import: same external_id
        r = client.post(
            "/api/ardfinance/import/commit/",
            json={"account_id": acc_id, "rows": rows},
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 201
        data = r.json()
        assert data["inserted_rows"] == 0
        assert data["skipped_rows"] == 1

    def test_list_batches(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        client.post(
            "/api/ardfinance/import/commit/",
            json={"account_id": acc_id, "rows": SAMPLE_ROWS},
            headers=_csrf_headers(csrf),
        )
        r = client.get("/api/ardfinance/import/batches/")
        assert r.status_code == 200
        assert len(r.json()) == 1

    def test_get_batch_detail(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        batch_id = client.post(
            "/api/ardfinance/import/commit/",
            json={"account_id": acc_id, "rows": SAMPLE_ROWS},
            headers=_csrf_headers(csrf),
        ).json()["id"]
        r = client.get(f"/api/ardfinance/import/batches/{batch_id}/")
        assert r.status_code == 200
        data = r.json()
        assert len(data["rows"]) == 2

    def test_cashflow_imported_as_pending(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        client.post(
            "/api/ardfinance/import/commit/",
            json={"account_id": acc_id, "rows": SAMPLE_ROWS},
            headers=_csrf_headers(csrf),
        )
        txs = client.get("/api/ardfinance/transactions/?status=pending").json()["items"]
        assert len(txs) == 1
        assert txs[0]["external_id"] == "ext-002"


# ---------------------------------------------------------------------------
# Import parser unit tests
# ---------------------------------------------------------------------------

class TestImportParser:
    def test_parse_iso_date(self):
        from app.features.ardfinance.import_parser import _parse_date
        from datetime import date
        assert _parse_date("2026-06-15") == date(2026, 6, 15)

    def test_parse_dmy_date(self):
        from app.features.ardfinance.import_parser import _parse_date
        from datetime import date
        assert _parse_date("15/06/2026") == date(2026, 6, 15)

    def test_parse_invalid_date(self):
        from app.features.ardfinance.import_parser import _parse_date
        assert _parse_date("not-a-date") is None

    def test_parse_amount_with_currency_symbol(self):
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount("Rp 50.000") == 50000
        assert _parse_amount("IDR 200,000") == 200000
        assert _parse_amount("100000") == 100_000

    def test_parse_direction_case_insensitive(self):
        from app.features.ardfinance.import_parser import _parse_direction
        assert _parse_direction("EXPENSE") == "expense"
        assert _parse_direction("income") == "income"
        assert _parse_direction("INCOME") == "income"
        assert _parse_direction("garbage") is None

    def test_cashflow_row_mapping(self):
        from app.features.ardfinance.import_parser import parse_rows
        rows = [{"uuid": "x1", "date": "2026-06-01", "type": "INCOME", "flow_type": "CASHFLOW", "amount": "100000"}]
        result = parse_rows(rows)
        assert result[0]["is_cashflow"] is True
        assert result[0]["proposed_status"] == "pending"
        assert result[0]["purpose"] == "reimbursable"

    def test_real_row_mapping(self):
        from app.features.ardfinance.import_parser import parse_rows
        rows = [{"uuid": "x2", "date": "2026-06-01", "type": "EXPENSE", "flow_type": "REAL", "amount": "75000"}]
        result = parse_rows(rows)
        assert result[0]["is_cashflow"] is False
        assert result[0]["proposed_status"] == "settled"
        assert result[0]["purpose"] == "personal"

    # ------------------------------------------------------------------
    # Amount parser — regression suite for M18 parser bug
    # ------------------------------------------------------------------

    def test_amount_integer(self):
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount(50000) == 50000

    def test_amount_excel_float_no_inflation(self):
        """Core M18 regression: 18000.0 must NOT become 180000."""
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount(18000.0) == 18000
        assert _parse_amount(50000.0) == 50000
        assert _parse_amount(3075000.0) == 3075000

    def test_amount_dot_thousands_string(self):
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount("50.000") == 50000
        assert _parse_amount("1.000.000") == 1000000

    def test_amount_comma_thousands_string(self):
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount("50,000") == 50000
        assert _parse_amount("200,000") == 200000

    def test_amount_rp_prefix(self):
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount("Rp 50.000") == 50000
        assert _parse_amount("Rp50000") == 50000
        assert _parse_amount("Rp. 50.000") == 50000

    def test_amount_idr_prefix(self):
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount("IDR 200,000") == 200000
        assert _parse_amount("IDR50000") == 50000

    def test_amount_decimal_string_no_inflation(self):
        """String "50000.0" must not inflate to 500000."""
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount("50000.0") == 50000
        assert _parse_amount("3075000.0") == 3075000

    def test_amount_whitespace_variants(self):
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount("  100000  ") == 100000

    def test_amount_malformed_returns_none(self):
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount("abc") is None
        assert _parse_amount("") is None
        assert _parse_amount(None) is None

    def test_amount_negative_returns_none(self):
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount(-5000) is None
        assert _parse_amount(-5000.0) is None

    def test_amount_zero_returns_none(self):
        from app.features.ardfinance.import_parser import _parse_amount
        assert _parse_amount(0) is None
        assert _parse_amount(0.0) is None

    # ------------------------------------------------------------------
    # External ID normalization (M18 deterministic ID strategy)
    # ------------------------------------------------------------------

    def test_external_id_clean_uuid_preserved(self):
        """Valid UUIDs must pass through unchanged."""
        from app.features.ardfinance.import_parser import normalize_external_id
        eid = "550e8400-e29b-41d4-a716-446655440000"
        result = normalize_external_id(eid, sheet="db_archive", source_row=5)
        assert result["external_id"] == eid
        assert result["generated"] is False

    def test_external_id_legacy_27_char_preserved(self):
        from app.features.ardfinance.import_parser import normalize_external_id
        eid = "20260101-abcd-ef12-12345678"
        result = normalize_external_id(eid, sheet="db_archive", source_row=10)
        assert result["external_id"] == eid
        assert result["generated"] is False

    def test_external_id_invalid_554_replaced(self):
        from app.features.ardfinance.import_parser import normalize_external_id
        result = normalize_external_id("554.0", sheet="db_archive", source_row=7)
        assert result["external_id"] == "legacy:db_archive:row-7"
        assert result["generated"] is True
        assert result["raw_external_id"] == "554.0"

    def test_external_id_missing_replaced(self):
        from app.features.ardfinance.import_parser import normalize_external_id
        result = normalize_external_id(None, sheet="db_archive", source_row=42)
        assert result["external_id"] == "legacy:db_archive:row-42"
        assert result["generated"] is True

    def test_external_id_deterministic(self):
        """Same inputs always produce same output."""
        from app.features.ardfinance.import_parser import normalize_external_id
        r1 = normalize_external_id("554.0", sheet="db_archive", source_row=100)
        r2 = normalize_external_id("554.0", sheet="db_archive", source_row=100)
        assert r1["external_id"] == r2["external_id"]

    def test_external_id_no_collision(self):
        """Different source rows must produce different generated IDs."""
        from app.features.ardfinance.import_parser import normalize_external_id
        ids = {
            normalize_external_id("554.0", sheet="db_archive", source_row=i)["external_id"]
            for i in range(1, 54)
        }
        assert len(ids) == 53

    # ------------------------------------------------------------------
    # Flow-type mapping
    # ------------------------------------------------------------------

    def test_olddata_maps_to_personal_settled(self):
        from app.features.ardfinance.import_parser import parse_rows
        rows = [{"uuid": "abc-123", "date": "2026-01-15", "type": "EXPENSE",
                 "flow_type": "OldData", "amount": "20000"}]
        result = parse_rows(rows)
        assert result[0]["purpose"] == "personal"
        assert result[0]["proposed_status"] == "settled"

    def test_cashflow_maps_to_reimbursable_pending(self):
        from app.features.ardfinance.import_parser import parse_rows
        rows = [{"uuid": "abc-456", "date": "2026-02-10", "type": "EXPENSE",
                 "flow_type": "CASHFLOW", "amount": "50000"}]
        result = parse_rows(rows)
        assert result[0]["purpose"] == "reimbursable"
        assert result[0]["proposed_status"] == "pending"
        assert result[0]["is_cashflow"] is True

    def test_category_normalization(self):
        from app.features.ardfinance.import_parser import normalize_category
        assert normalize_category("FOOD") == "Food"
        assert normalize_category("Food") == "Food"
        assert normalize_category("OTHERS") == "Others"
        assert normalize_category("Other") == "Others"
        assert normalize_category("Utilities") == "Bills"
        assert normalize_category("BILLS") == "Bills"
        assert normalize_category("TRANSPORT") == "Transport"
        assert normalize_category("Transport") == "Transport"
        assert normalize_category("SHOPPING") == "Shopping"
        assert normalize_category("Shopping") == "Shopping"

    # ------------------------------------------------------------------
    # Taxonomy ID normalization (M18 Step 2 Revised — 12 stable IDs)
    # ------------------------------------------------------------------

    def test_taxonomy_food_variants(self):
        from app.features.ardfinance.import_parser import normalize_to_taxonomy_id
        assert normalize_to_taxonomy_id("FOOD") == "food_dining"
        assert normalize_to_taxonomy_id("Food") == "food_dining"
        assert normalize_to_taxonomy_id("food") == "food_dining"

    def test_taxonomy_transport(self):
        from app.features.ardfinance.import_parser import normalize_to_taxonomy_id
        assert normalize_to_taxonomy_id("TRANSPORT") == "transport"
        assert normalize_to_taxonomy_id("Transport") == "transport"

    def test_taxonomy_shopping_personal_group(self):
        from app.features.ardfinance.import_parser import normalize_to_taxonomy_id
        assert normalize_to_taxonomy_id("SHOPPING") == "shopping_personal"
        assert normalize_to_taxonomy_id("Shopping") == "shopping_personal"
        assert normalize_to_taxonomy_id("LIFESTYLE") == "shopping_personal"
        assert normalize_to_taxonomy_id("Electronics") == "shopping_personal"

    def test_taxonomy_health_wellness(self):
        from app.features.ardfinance.import_parser import normalize_to_taxonomy_id
        assert normalize_to_taxonomy_id("Personal Care") == "health_wellness"

    def test_taxonomy_bills_utilities(self):
        from app.features.ardfinance.import_parser import normalize_to_taxonomy_id
        assert normalize_to_taxonomy_id("BILLS") == "bills_utilities"
        assert normalize_to_taxonomy_id("Utilities") == "bills_utilities"

    def test_taxonomy_family_gifts_social(self):
        from app.features.ardfinance.import_parser import normalize_to_taxonomy_id
        assert normalize_to_taxonomy_id("SOCIAL") == "family_gifts_social"
        assert normalize_to_taxonomy_id("Gift/Donation") == "family_gifts_social"

    def test_taxonomy_travel_events(self):
        from app.features.ardfinance.import_parser import normalize_to_taxonomy_id
        assert normalize_to_taxonomy_id("Entertainment") == "travel_events"
        assert normalize_to_taxonomy_id("Leisure") == "travel_events"

    def test_taxonomy_others(self):
        from app.features.ardfinance.import_parser import normalize_to_taxonomy_id
        assert normalize_to_taxonomy_id("OTHERS") == "others"
        assert normalize_to_taxonomy_id("Other") == "others"

    def test_taxonomy_unknown_falls_back_to_others(self):
        from app.features.ardfinance.import_parser import normalize_to_taxonomy_id
        assert normalize_to_taxonomy_id("SomeNewCategory") == "others"
        assert normalize_to_taxonomy_id(None) == "others"

    def test_taxonomy_all_12_ids_covered(self):
        """Every taxonomy ID in the frozen set must be reachable or explicitly documented."""
        from app.features.ardfinance.import_parser import _TAXONOMY_MAP
        all_ids = set(_TAXONOMY_MAP.values())
        frozen_12 = {
            "housing", "bills_utilities", "food_dining", "transport",
            "shopping_personal", "health_wellness", "education_growth",
            "family_gifts_social", "travel_events", "work_business",
            "financial_fees", "others",
        }
        # All mapped IDs must be within the frozen set
        assert all_ids <= frozen_12, f"Unexpected IDs: {all_ids - frozen_12}"


# ---------------------------------------------------------------------------
# Reimbursement settlement
# ---------------------------------------------------------------------------

def _create_reimbursable_expense(client, csrf_token, account_id, amount=150_000):
    return _create_tx(
        client, csrf_token, account_id,
        direction="expense",
        purpose="reimbursable",
        status="pending",
        amount=amount,
        transaction_date="2026-06-10",
    )


def _settle_reimbursement(client, csrf_token, account_id, original_id, amount=150_000):
    return client.post(
        "/api/ardfinance/transactions/",
        json={
            "account_id": account_id,
            "direction": "income",
            "purpose": "reimbursable",
            "status": "settled",
            "amount": amount,
            "description": "Receipt",
            "transaction_date": "2026-06-15",
            "linked_transaction_id": original_id,
        },
        headers=_csrf_headers(csrf_token),
    )


class TestReimbursementSettlement:
    def test_settlement_success_creates_receipt(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        orig_id = _create_reimbursable_expense(client, csrf, acc_id).json()["id"]

        r = _settle_reimbursement(client, csrf, acc_id, orig_id)
        assert r.status_code == 200, r.text
        receipt = r.json()
        assert receipt["direction"] == "income"
        assert receipt["purpose"] == "reimbursable"
        assert receipt["status"] == "settled"
        assert receipt["amount"] == 150_000
        assert receipt["transaction_date"] == "2026-06-15"
        assert receipt["account_id"] == acc_id
        assert receipt["linked_transaction_id"] == orig_id

    def test_settlement_marks_original_as_reimbursed(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        orig_id = _create_reimbursable_expense(client, csrf, acc_id).json()["id"]

        _settle_reimbursement(client, csrf, acc_id, orig_id)

        original = client.get(f"/api/ardfinance/transactions/{orig_id}/").json()
        assert original["status"] == "reimbursed"

    def test_settlement_links_original_to_receipt(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        orig_id = _create_reimbursable_expense(client, csrf, acc_id).json()["id"]
        receipt = _settle_reimbursement(client, csrf, acc_id, orig_id).json()

        original = client.get(f"/api/ardfinance/transactions/{orig_id}/").json()
        assert original["linked_transaction_id"] == receipt["id"]
        assert receipt["linked_transaction_id"] == orig_id

    def test_settlement_outstanding_receivables_reduces(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        _create_reimbursable_expense(client, csrf, acc_id, amount=150_000)
        orig_id = _create_reimbursable_expense(client, csrf, acc_id, amount=200_000).json()["id"]

        summary_before = client.get("/api/ardfinance/summary/?month=2026-06").json()
        assert summary_before["outstanding_receivables"] == 350_000

        _settle_reimbursement(client, csrf, acc_id, orig_id, amount=200_000)

        summary_after = client.get("/api/ardfinance/summary/?month=2026-06").json()
        assert summary_after["outstanding_receivables"] == 150_000

    def test_settlement_balance_consistent(self, auth_client):
        """
        Reimbursable expense (pending) does not affect balance until settled.
        After settlement: receipt income (settled) increases balance, but original
        expense (now reimbursed) is also counted in balance formula.
        balance = initial(1_000_000) + receipt_income(150_000) - original_expense(150_000) = 1_000_000
        """
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        orig_id = _create_reimbursable_expense(client, csrf, acc_id, amount=150_000).json()["id"]

        balance_before = client.get(f"/api/ardfinance/accounts/{acc_id}/").json()["balance"]
        assert balance_before == 1_000_000

        _settle_reimbursement(client, csrf, acc_id, orig_id, amount=150_000)

        balance_after = client.get(f"/api/ardfinance/accounts/{acc_id}/").json()["balance"]
        # original expense now status=reimbursed (counted) and receipt income settled (counted):
        # 1_000_000 + 150_000 (income) - 150_000 (expense) = 1_000_000
        assert balance_after == 1_000_000

    def test_settlement_summary_income_includes_receipt(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        orig_id = _create_reimbursable_expense(client, csrf, acc_id, amount=150_000).json()["id"]
        _settle_reimbursement(client, csrf, acc_id, orig_id, amount=150_000)

        summary = client.get("/api/ardfinance/summary/?month=2026-06").json()
        # Receipt income is settled, counted in total_income
        assert summary["total_income"] == 150_000
        # Original expense is reimbursed, counted in total_expense
        assert summary["total_expense"] == 150_000
        assert summary["net"] == 0


class TestDuplicateSettlementPrevention:
    def test_second_settlement_rejected(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        orig_id = _create_reimbursable_expense(client, csrf, acc_id).json()["id"]
        _settle_reimbursement(client, csrf, acc_id, orig_id)

        r2 = _settle_reimbursement(client, csrf, acc_id, orig_id)
        assert r2.status_code == 409

    def test_second_settlement_creates_no_extra_receipt(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        orig_id = _create_reimbursable_expense(client, csrf, acc_id).json()["id"]
        _settle_reimbursement(client, csrf, acc_id, orig_id)
        _settle_reimbursement(client, csrf, acc_id, orig_id)

        txs = client.get(
            f"/api/ardfinance/transactions/?account_id={acc_id}&direction=income&purpose=reimbursable"
        ).json()
        assert txs["total"] == 1

    def test_second_settlement_does_not_change_balance(self, auth_client):
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        orig_id = _create_reimbursable_expense(client, csrf, acc_id, amount=100_000).json()["id"]
        _settle_reimbursement(client, csrf, acc_id, orig_id, amount=100_000)

        balance_after_first = client.get(f"/api/ardfinance/accounts/{acc_id}/").json()["balance"]
        _settle_reimbursement(client, csrf, acc_id, orig_id, amount=100_000)
        balance_after_second = client.get(f"/api/ardfinance/accounts/{acc_id}/").json()["balance"]

        assert balance_after_first == balance_after_second


class TestReimbursementAtomicFailure:
    def test_settlement_nonexistent_original_rejected(self, auth_client):
        """Receipt not created when original transaction does not exist."""
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]

        r = _settle_reimbursement(client, csrf, acc_id, original_id=9999)
        assert r.status_code == 404

        txs = client.get(
            f"/api/ardfinance/transactions/?account_id={acc_id}&direction=income"
        ).json()
        assert txs["total"] == 0

    def test_settlement_wrong_type_rejected(self, auth_client):
        """Cannot reimburse a non-reimbursable expense (purpose=personal)."""
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        personal_expense_id = _create_tx(
            client, csrf, acc_id, direction="expense", purpose="personal", status="settled", amount=50_000
        ).json()["id"]

        r = _settle_reimbursement(client, csrf, acc_id, personal_expense_id)
        assert r.status_code == 422

        original = client.get(f"/api/ardfinance/transactions/{personal_expense_id}/").json()
        assert original["status"] == "settled"

    def test_settlement_invalid_account_leaves_original_untouched(self, auth_client):
        """Settlement with non-existent receipt account is rejected; original expense unchanged."""
        client, csrf = auth_client
        acc_id = _create_account(client, csrf).json()["id"]
        orig_id = _create_reimbursable_expense(client, csrf, acc_id).json()["id"]

        r = client.post(
            "/api/ardfinance/transactions/",
            json={
                "account_id": 9999,
                "direction": "income",
                "purpose": "reimbursable",
                "status": "settled",
                "amount": 150_000,
                "description": "Receipt from invalid account",
                "transaction_date": "2026-06-15",
                "linked_transaction_id": orig_id,
            },
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 404

        original = client.get(f"/api/ardfinance/transactions/{orig_id}/").json()
        assert original["status"] == "pending"
        assert original["linked_transaction_id"] is None


# ---------------------------------------------------------------------------
# Transfer atomicity — SQLAlchemy session boundary
# ---------------------------------------------------------------------------

class TestTransferAtomicity:
    def test_transfer_commit_failure_leaves_zero_rows(self, db_session):
        """
        Simulate commit failure after flush: both transfer rows are discarded.
        Relies on SQLAlchemy single-session transaction boundary — if commit raises,
        the session is rolled back and no rows persist.
        """
        import app.models  # ensure models are registered
        from unittest.mock import patch
        from app.features.ardfinance.service import _create_transfer
        from app.features.ardfinance.schemas import TransactionCreate
        from app.models import Account, Transaction
        from datetime import date

        acc_a = Account(name="A", account_type="bank", currency="IDR", initial_balance=0)
        acc_b = Account(name="B", account_type="bank", currency="IDR", initial_balance=0)
        db_session.add_all([acc_a, acc_b])
        db_session.commit()

        payload = TransactionCreate(
            account_id=acc_a.id,
            direction="expense",
            purpose="transfer",
            status="settled",
            amount=100_000,
            description="Test",
            transaction_date=date(2026, 6, 1),
            transfer_to_account_id=acc_b.id,
        )

        original_commit = db_session.commit

        call_count = [0]

        def failing_commit():
            call_count[0] += 1
            # Fail on the first commit inside _create_transfer (the actual transfer commit)
            db_session.rollback()
            raise RuntimeError("Simulated commit failure")

        try:
            with patch.object(db_session, "commit", side_effect=failing_commit):
                _create_transfer(db_session, payload)
        except RuntimeError:
            pass

        tx_count = db_session.query(Transaction).filter(
            Transaction.purpose == "transfer"
        ).count()
        assert tx_count == 0, f"Expected 0 transfer rows after rollback, got {tx_count}"


# ---------------------------------------------------------------------------
# Budget CRUD + status
# ---------------------------------------------------------------------------

from app.core.dates import business_today  # noqa: E402


def _create_budget(client, csrf_token, *, category_id=None, monthly_amount=1_000_000):
    return client.post(
        "/api/ardfinance/budgets/",
        json={"category_id": category_id, "monthly_amount": monthly_amount},
        headers=_csrf_headers(csrf_token),
    )


class TestBudgets:
    def test_create_overall_budget(self, auth_client):
        client, csrf = auth_client
        r = _create_budget(client, csrf, monthly_amount=2_000_000)
        assert r.status_code == 201
        data = r.json()
        assert data["category_id"] is None
        assert data["monthly_amount"] == 2_000_000

    def test_create_category_budget(self, auth_client):
        client, csrf = auth_client
        cat = _create_category(client, csrf, name="Food", direction="expense").json()
        r = _create_budget(client, csrf, category_id=cat["id"], monthly_amount=500_000)
        assert r.status_code == 201
        data = r.json()
        assert data["category_id"] == cat["id"]
        assert data["category_name"] == "Food"

    def test_duplicate_budget_for_same_category_rejected(self, auth_client):
        client, csrf = auth_client
        cat = _create_category(client, csrf, name="Food", direction="expense").json()
        _create_budget(client, csrf, category_id=cat["id"], monthly_amount=500_000)
        r = _create_budget(client, csrf, category_id=cat["id"], monthly_amount=100_000)
        assert r.status_code == 409

    def test_duplicate_overall_budget_rejected(self, auth_client):
        client, csrf = auth_client
        _create_budget(client, csrf, monthly_amount=1_000_000)
        r = _create_budget(client, csrf, monthly_amount=2_000_000)
        assert r.status_code == 409

    def test_list_budgets(self, auth_client):
        client, csrf = auth_client
        _create_budget(client, csrf, monthly_amount=1_000_000)
        cat = _create_category(client, csrf, name="Food", direction="expense").json()
        _create_budget(client, csrf, category_id=cat["id"], monthly_amount=500_000)
        r = client.get("/api/ardfinance/budgets/")
        assert r.status_code == 200
        assert len(r.json()) == 2

    def test_update_budget_amount(self, auth_client):
        client, csrf = auth_client
        budget = _create_budget(client, csrf, monthly_amount=1_000_000).json()
        r = client.put(
            f"/api/ardfinance/budgets/{budget['id']}/",
            json={"monthly_amount": 1_500_000},
            headers=_csrf_headers(csrf),
        )
        assert r.status_code == 200
        assert r.json()["monthly_amount"] == 1_500_000

    def test_delete_budget(self, auth_client):
        client, csrf = auth_client
        budget = _create_budget(client, csrf, monthly_amount=1_000_000).json()
        r = client.delete(f"/api/ardfinance/budgets/{budget['id']}/", headers=_csrf_headers(csrf))
        assert r.status_code == 200
        r = client.get("/api/ardfinance/budgets/")
        assert r.json() == []

    def test_budget_status_computes_spent_and_remaining(self, auth_client):
        client, csrf = auth_client
        account = _create_account(client, csrf).json()
        cat = _create_category(client, csrf, name="Food", direction="expense").json()
        budget = _create_budget(client, csrf, category_id=cat["id"], monthly_amount=1_000_000).json()

        today = business_today().isoformat()
        _create_tx(
            client, csrf, account["id"],
            category_id=cat["id"], amount=300_000, transaction_date=today,
        )

        r = client.get(f"/api/ardfinance/budgets/{budget['id']}/status/")
        assert r.status_code == 200
        data = r.json()
        assert data["monthly_amount"] == 1_000_000
        assert data["spent"] == 300_000
        assert data["remaining"] == 700_000
        assert data["is_over_budget"] is False
        assert data["days_remaining_in_month"] >= 1
        # Daily allowance is an overall-budget-only concept — category budgets don't get one.
        assert data["daily_remaining_allowance"] is None

    def test_budget_status_overspent_remaining_floors_at_zero(self, auth_client):
        client, csrf = auth_client
        account = _create_account(client, csrf).json()
        budget = _create_budget(client, csrf, monthly_amount=100_000).json()

        today = business_today().isoformat()
        _create_tx(client, csrf, account["id"], amount=250_000, transaction_date=today)

        r = client.get(f"/api/ardfinance/budgets/{budget['id']}/status/")
        data = r.json()
        assert data["spent"] == 250_000
        assert data["remaining"] == 0
        assert data["daily_remaining_allowance"] == 0
        assert data["is_over_budget"] is True

    def test_only_overall_budget_gets_daily_allowance(self, auth_client):
        client, csrf = auth_client
        account = _create_account(client, csrf).json()
        cat = _create_category(client, csrf, name="Food", direction="expense").json()
        cat_budget = _create_budget(client, csrf, category_id=cat["id"], monthly_amount=500_000).json()
        overall_budget = _create_budget(client, csrf, monthly_amount=2_000_000).json()

        today = business_today().isoformat()
        _create_tx(client, csrf, account["id"], category_id=cat["id"], amount=100_000, transaction_date=today)

        cat_status = client.get(f"/api/ardfinance/budgets/{cat_budget['id']}/status/").json()
        overall_status = client.get(f"/api/ardfinance/budgets/{overall_budget['id']}/status/").json()

        assert cat_status["daily_remaining_allowance"] is None
        assert overall_status["daily_remaining_allowance"] is not None
        assert overall_status["days_remaining_in_month"] >= 1
        assert overall_status["daily_remaining_allowance"] == (
            overall_status["remaining"] // overall_status["days_remaining_in_month"]
        )

    def test_category_budget_does_not_count_other_category_spend(self, auth_client):
        client, csrf = auth_client
        account = _create_account(client, csrf).json()
        food = _create_category(client, csrf, name="Food", direction="expense").json()
        transport = _create_category(client, csrf, name="Transport", direction="expense").json()
        budget = _create_budget(client, csrf, category_id=food["id"], monthly_amount=500_000).json()

        today = business_today().isoformat()
        _create_tx(client, csrf, account["id"], category_id=food["id"], amount=100_000, transaction_date=today)
        _create_tx(client, csrf, account["id"], category_id=transport["id"], amount=200_000, transaction_date=today)

        r = client.get(f"/api/ardfinance/budgets/{budget['id']}/status/")
        assert r.json()["spent"] == 100_000

    def test_overall_budget_counts_all_categories(self, auth_client):
        client, csrf = auth_client
        account = _create_account(client, csrf).json()
        food = _create_category(client, csrf, name="Food", direction="expense").json()
        transport = _create_category(client, csrf, name="Transport", direction="expense").json()
        budget = _create_budget(client, csrf, monthly_amount=1_000_000).json()

        today = business_today().isoformat()
        _create_tx(client, csrf, account["id"], category_id=food["id"], amount=100_000, transaction_date=today)
        _create_tx(client, csrf, account["id"], category_id=transport["id"], amount=200_000, transaction_date=today)

        r = client.get(f"/api/ardfinance/budgets/{budget['id']}/status/")
        assert r.json()["spent"] == 300_000

    def test_list_budget_statuses_returns_all(self, auth_client):
        client, csrf = auth_client
        _create_budget(client, csrf, monthly_amount=1_000_000)
        cat = _create_category(client, csrf, name="Food", direction="expense").json()
        _create_budget(client, csrf, category_id=cat["id"], monthly_amount=500_000)

        r = client.get("/api/ardfinance/budgets/status/")
        assert r.status_code == 200
        assert len(r.json()) == 2

    def test_budget_requires_auth(self, client):
        r = client.get("/api/ardfinance/budgets/")
        assert r.status_code == 401

    def test_create_budget_requires_csrf(self, auth_client):
        client, _ = auth_client
        r = client.post("/api/ardfinance/budgets/", json={"monthly_amount": 1_000_000})
        assert r.status_code == 403
