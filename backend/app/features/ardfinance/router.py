from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Request, Query
from sqlalchemy.orm import Session

from ...core.auth import AuthContext, get_auth_context, require_csrf
from ...core.database import get_db
from .schemas import (
    AccountCreate, AccountOut, AccountUpdate,
    BudgetCreate, BudgetOut, BudgetStatusOut, BudgetUpdate,
    CategoryCreate, CategoryOut, CategoryUpdate,
    ImportBatchDetailOut, ImportBatchOut,
    ImportCommitRequest, ImportPreviewRequest, ImportPreviewResponse,
    PaginatedTransactions, SummaryOut,
    TransactionCreate, TransactionOut, TransactionUpdate,
)
from . import service
from .import_file_parser import parse_import_file

router = APIRouter(prefix="/api/ardfinance", tags=["ardfinance"])


# ---------------------------------------------------------------------------
# Accounts
# ---------------------------------------------------------------------------

@router.get("/accounts/", response_model=list[AccountOut])
def list_accounts(
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.list_accounts(db)


@router.post("/accounts/", response_model=AccountOut, status_code=201)
def create_account(
    payload: AccountCreate,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.create_account(db, payload)


@router.get("/accounts/{account_id}/", response_model=AccountOut)
def get_account(
    account_id: int,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.get_account(db, account_id)


@router.put("/accounts/{account_id}/", response_model=AccountOut)
def update_account(
    account_id: int,
    payload: AccountUpdate,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.update_account(db, account_id, payload)


@router.delete("/accounts/{account_id}/")
def archive_account(
    account_id: int,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.archive_account(db, account_id)


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

@router.get("/categories/", response_model=list[CategoryOut])
def list_categories(
    direction: str | None = Query(None),
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.list_categories(db, direction)


@router.post("/categories/", response_model=CategoryOut, status_code=201)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.create_category(db, payload)


@router.put("/categories/{cat_id}/", response_model=CategoryOut)
def update_category(
    cat_id: int,
    payload: CategoryUpdate,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.update_category(db, cat_id, payload)


@router.delete("/categories/{cat_id}/")
def archive_category(
    cat_id: int,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.archive_category(db, cat_id)


# ---------------------------------------------------------------------------
# Budgets
# ---------------------------------------------------------------------------

@router.get("/budgets/", response_model=list[BudgetOut])
def list_budgets(
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.list_budgets(db)


@router.post("/budgets/", response_model=BudgetOut, status_code=201)
def create_budget(
    payload: BudgetCreate,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.create_budget(db, payload)


@router.put("/budgets/{budget_id}/", response_model=BudgetOut)
def update_budget(
    budget_id: int,
    payload: BudgetUpdate,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.update_budget(db, budget_id, payload)


@router.delete("/budgets/{budget_id}/")
def delete_budget(
    budget_id: int,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.delete_budget(db, budget_id)


@router.get("/budgets/status/", response_model=list[BudgetStatusOut])
def list_budget_statuses(
    month: str | None = Query(None, description="YYYY-MM, defaults to current month"),
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.list_budget_statuses(db, month)


@router.get("/budgets/{budget_id}/status/", response_model=BudgetStatusOut)
def get_budget_status(
    budget_id: int,
    month: str | None = Query(None, description="YYYY-MM, defaults to current month"),
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.get_budget_status_by_id(db, budget_id, month)


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------

@router.get("/transactions/", response_model=PaginatedTransactions)
def list_transactions(
    account_id: int | None = Query(None),
    direction: str | None = Query(None),
    purpose: str | None = Query(None),
    status: str | None = Query(None),
    category_id: int | None = Query(None),
    uncategorized: bool = Query(False, description="If true, only return transactions with no category (ignores category_id)"),
    date_from: date | None = Query(None),
    date_to: date | None = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.list_transactions(
        db, account_id, direction, purpose, status, category_id, uncategorized,
        date_from, date_to, page, page_size,
    )


@router.post("/transactions/")
def create_transaction(
    payload: TransactionCreate,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.create_transaction(db, payload)


@router.get("/transactions/{tx_id}/", response_model=TransactionOut)
def get_transaction(
    tx_id: int,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.get_transaction(db, tx_id)


@router.put("/transactions/{tx_id}/", response_model=TransactionOut)
def update_transaction(
    tx_id: int,
    payload: TransactionUpdate,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.update_transaction(db, tx_id, payload)


@router.delete("/transactions/{tx_id}/")
def delete_transaction(
    tx_id: int,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.delete_transaction(db, tx_id)


# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------

@router.get("/summary/", response_model=SummaryOut)
def get_summary(
    month: str = Query(..., description="YYYY-MM"),
    account_id: int | None = Query(None),
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.get_summary(db, month, account_id)


# ---------------------------------------------------------------------------
# Import
# ---------------------------------------------------------------------------

@router.post("/import/preview/", response_model=ImportPreviewResponse)
async def preview_import(
    request: Request,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    content_type = request.headers.get("content-type", "")
    if content_type.startswith("multipart/form-data"):
        form = await request.form()
        raw_account_id = form.get("account_id")
        upload = form.get("file")
        if raw_account_id is None:
            raise HTTPException(status_code=400, detail="account_id wajib diisi")
        if upload is None or not hasattr(upload, "filename") or not hasattr(upload, "read"):
            raise HTTPException(status_code=400, detail="file wajib diunggah")
        try:
            account_id = int(str(raw_account_id))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="account_id tidak valid") from exc
        content = await upload.read()
        rows = parse_import_file(upload.filename or "", content)
        payload = ImportPreviewRequest(account_id=account_id, rows=rows)
        return service.preview_import(db, payload)

    payload = ImportPreviewRequest.model_validate(await request.json())
    return service.preview_import(db, payload)


@router.post("/import/commit/", status_code=201)
def commit_import(
    payload: ImportCommitRequest,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(require_csrf),
):
    return service.commit_import(db, payload)


@router.get("/import/batches/", response_model=list[ImportBatchOut])
def list_batches(
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.list_batches(db)


@router.get("/import/batches/{batch_id}/", response_model=ImportBatchDetailOut)
def get_batch(
    batch_id: int,
    db: Session = Depends(get_db),
    _auth: AuthContext = Depends(get_auth_context),
):
    return service.get_batch(db, batch_id)
