"""
Automated tests for Finance backend (M16).
All tests use in-memory SQLite via conftest.py fixtures.
"""
import pytest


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
