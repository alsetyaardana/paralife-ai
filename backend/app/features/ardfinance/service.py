from __future__ import annotations

from datetime import date
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ...core.dates import business_today
from ...models import Account, Budget, FinanceCategory, ImportBatch, ImportBatchRow, Transaction
from .import_parser import parse_rows
from .schemas import (
    AccountCreate, AccountUpdate, BudgetCreate, BudgetUpdate, CategoryCreate, CategoryUpdate,
    ImportCommitRequest, ImportPreviewRequest, ImportPreviewResponse,
    TransactionCreate, TransactionUpdate,
)

# ---------------------------------------------------------------------------
# Balance computation
# ---------------------------------------------------------------------------

SETTLED_STATUSES = ("settled", "reimbursed")


def compute_balance(db: Session, account_id: int) -> int:
    income = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.account_id == account_id,
            Transaction.direction == "income",
            Transaction.is_deleted.is_(False),
            Transaction.status.in_(SETTLED_STATUSES),
        )
    ) or 0
    expense = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.account_id == account_id,
            Transaction.direction == "expense",
            Transaction.is_deleted.is_(False),
            Transaction.status.in_(SETTLED_STATUSES),
        )
    ) or 0
    account = db.get(Account, account_id)
    initial = account.initial_balance if account else 0
    return initial + income - expense


# ---------------------------------------------------------------------------
# Accounts
# ---------------------------------------------------------------------------

def list_accounts(db: Session) -> list[dict]:
    accounts = db.scalars(select(Account).order_by(Account.sort_order, Account.id)).all()
    return [_account_out(db, a) for a in accounts]


def get_account(db: Session, account_id: int) -> dict:
    a = db.get(Account, account_id)
    if not a:
        raise HTTPException(status_code=404, detail="Account tidak ditemukan")
    return _account_out(db, a)


def create_account(db: Session, payload: AccountCreate) -> dict:
    a = Account(**payload.model_dump())
    db.add(a)
    db.commit()
    db.refresh(a)
    return _account_out(db, a)


def update_account(db: Session, account_id: int, payload: AccountUpdate) -> dict:
    a = db.get(Account, account_id)
    if not a:
        raise HTTPException(status_code=404, detail="Account tidak ditemukan")
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(a, k, v)
    db.commit()
    db.refresh(a)
    return _account_out(db, a)


def archive_account(db: Session, account_id: int) -> dict:
    a = db.get(Account, account_id)
    if not a:
        raise HTTPException(status_code=404, detail="Account tidak ditemukan")
    a.is_active = False
    db.commit()
    return {"detail": "Account archived"}


def _account_out(db: Session, a: Account) -> dict:
    return {
        "id": a.id,
        "name": a.name,
        "account_type": a.account_type,
        "currency": a.currency,
        "initial_balance": a.initial_balance,
        "balance": compute_balance(db, a.id),
        "color": a.color,
        "is_active": a.is_active,
        "sort_order": a.sort_order,
        "created_at": a.created_at,
        "updated_at": a.updated_at,
    }


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

def list_categories(db: Session, direction: str | None = None) -> list[dict]:
    q = select(FinanceCategory)
    if direction:
        q = q.where(FinanceCategory.direction.in_([direction, "both"]))
    cats = db.scalars(q.order_by(FinanceCategory.name)).all()
    return [_cat_out(c) for c in cats]


def create_category(db: Session, payload: CategoryCreate) -> dict:
    existing = db.scalar(select(FinanceCategory).where(FinanceCategory.name == payload.name))
    if existing:
        raise HTTPException(status_code=409, detail="Nama kategori sudah ada")
    c = FinanceCategory(**payload.model_dump())
    db.add(c)
    db.commit()
    db.refresh(c)
    return _cat_out(c)


def update_category(db: Session, cat_id: int, payload: CategoryUpdate) -> dict:
    c = db.get(FinanceCategory, cat_id)
    if not c:
        raise HTTPException(status_code=404, detail="Kategori tidak ditemukan")
    if payload.name is not None:
        existing = db.scalar(
            select(FinanceCategory).where(FinanceCategory.name == payload.name, FinanceCategory.id != cat_id)
        )
        if existing:
            raise HTTPException(status_code=409, detail="Nama kategori sudah ada")
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(c, k, v)
    db.commit()
    db.refresh(c)
    return _cat_out(c)


def archive_category(db: Session, cat_id: int) -> dict:
    c = db.get(FinanceCategory, cat_id)
    if not c:
        raise HTTPException(status_code=404, detail="Kategori tidak ditemukan")
    c.is_active = False
    db.commit()
    return {"detail": "Category archived"}


def _cat_out(c: FinanceCategory) -> dict:
    return {
        "id": c.id,
        "name": c.name,
        "direction": c.direction,
        "color": c.color,
        "is_active": c.is_active,
        "created_at": c.created_at,
        "updated_at": c.updated_at,
    }


# ---------------------------------------------------------------------------
# Budgets
# ---------------------------------------------------------------------------

def list_budgets(db: Session) -> list[dict]:
    budgets = db.scalars(select(Budget).order_by(Budget.id)).all()
    return [_budget_out(db, b) for b in budgets]


def create_budget(db: Session, payload: BudgetCreate) -> dict:
    _require_category(db, payload.category_id)
    existing = db.scalar(select(Budget).where(Budget.category_id == payload.category_id))
    if existing:
        raise HTTPException(status_code=409, detail="Budget untuk kategori ini (atau overall) sudah ada")
    b = Budget(**payload.model_dump())
    db.add(b)
    db.commit()
    db.refresh(b)
    return _budget_out(db, b)


def update_budget(db: Session, budget_id: int, payload: BudgetUpdate) -> dict:
    b = db.get(Budget, budget_id)
    if not b:
        raise HTTPException(status_code=404, detail="Budget tidak ditemukan")
    for k, v in payload.model_dump(exclude_none=True).items():
        setattr(b, k, v)
    db.commit()
    db.refresh(b)
    return _budget_out(db, b)


def delete_budget(db: Session, budget_id: int) -> dict:
    b = db.get(Budget, budget_id)
    if not b:
        raise HTTPException(status_code=404, detail="Budget tidak ditemukan")
    db.delete(b)
    db.commit()
    return {"detail": "Budget deleted"}


def _budget_out(db: Session, b: Budget) -> dict:
    cat = db.get(FinanceCategory, b.category_id) if b.category_id else None
    return {
        "id": b.id,
        "category_id": b.category_id,
        "category_name": cat.name if cat else None,
        "monthly_amount": b.monthly_amount,
        "created_at": b.created_at,
        "updated_at": b.updated_at,
    }


def _budget_spent(db: Session, budget: Budget, date_from: date, date_to: date) -> int:
    conds = [
        Transaction.is_deleted.is_(False),
        Transaction.direction == "expense",
        Transaction.purpose != "transfer",
        Transaction.status.in_(SUMMARY_STATUSES),
        Transaction.transaction_date >= date_from,
        Transaction.transaction_date <= date_to,
    ]
    if budget.category_id is not None:
        conds.append(Transaction.category_id == budget.category_id)
    return db.scalar(select(func.coalesce(func.sum(Transaction.amount), 0)).where(*conds)) or 0


def get_budget_status(db: Session, budget: Budget, month: str | None = None) -> dict:
    from calendar import monthrange

    today = business_today()
    month = month or today.strftime("%Y-%m")
    try:
        year, mon = int(month[:4]), int(month[5:7])
        _, last_day = monthrange(year, mon)
        date_from = date(year, mon, 1)
        date_to = date(year, mon, last_day)
    except Exception:
        raise HTTPException(status_code=422, detail="Format month harus YYYY-MM")

    spent = _budget_spent(db, budget, date_from, date_to)
    remaining = max(budget.monthly_amount - spent, 0)

    if today < date_from:
        days_remaining = (date_to - date_from).days + 1
    elif today > date_to:
        days_remaining = 0
    else:
        days_remaining = (date_to - today).days + 1

    # Daily burn-rate alert only makes sense for the overall budget — per-category
    # spend isn't evenly distributed across days (e.g. a yearly-ish "Electronics"
    # category), so dividing it by days-left is misleading there.
    daily_allowance = None
    if budget.category_id is None:
        daily_allowance = remaining // days_remaining if days_remaining > 0 else 0
    cat = db.get(FinanceCategory, budget.category_id) if budget.category_id else None

    return {
        "budget_id": budget.id,
        "category_id": budget.category_id,
        "category_name": cat.name if cat else None,
        "month": month,
        "monthly_amount": budget.monthly_amount,
        "spent": spent,
        "remaining": remaining,
        "days_remaining_in_month": days_remaining,
        "daily_remaining_allowance": daily_allowance,
        "is_over_budget": spent > budget.monthly_amount,
    }


def get_budget_status_by_id(db: Session, budget_id: int, month: str | None = None) -> dict:
    b = db.get(Budget, budget_id)
    if not b:
        raise HTTPException(status_code=404, detail="Budget tidak ditemukan")
    return get_budget_status(db, b, month)


def list_budget_statuses(db: Session, month: str | None = None) -> list[dict]:
    budgets = db.scalars(select(Budget).order_by(Budget.id)).all()
    return [get_budget_status(db, b, month) for b in budgets]


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------

IMMUTABLE_STATUSES = ("reimbursed", "cancelled")
VALID_TRANSITIONS: dict[str, set[str]] = {
    "pending": {"settled", "cancelled"},
    "settled": {"cancelled"},
    "reimbursed": set(),
    "cancelled": set(),
}


def list_transactions(
    db: Session,
    account_id: int | None = None,
    direction: str | None = None,
    purpose: str | None = None,
    status: str | None = None,
    category_id: int | None = None,
    uncategorized: bool = False,
    date_from: date | None = None,
    date_to: date | None = None,
    page: int = 1,
    page_size: int = 20,
) -> dict:
    q = select(Transaction).where(Transaction.is_deleted.is_(False))
    if account_id:
        q = q.where(Transaction.account_id == account_id)
    if direction:
        q = q.where(Transaction.direction == direction)
    if purpose:
        q = q.where(Transaction.purpose == purpose)
    if status:
        q = q.where(Transaction.status == status)
    if uncategorized:
        q = q.where(Transaction.category_id.is_(None))
    elif category_id:
        q = q.where(Transaction.category_id == category_id)
    if date_from:
        q = q.where(Transaction.transaction_date >= date_from)
    if date_to:
        q = q.where(Transaction.transaction_date <= date_to)

    total = db.scalar(select(func.count()).select_from(q.subquery()))
    rows = db.scalars(
        q.order_by(Transaction.transaction_date.desc(), Transaction.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    import math
    return {
        "items": [_tx_out(db, t) for t in rows],
        "total": total or 0,
        "page": page,
        "page_size": page_size,
        "total_pages": math.ceil((total or 0) / page_size) if page_size else 1,
    }


def get_transaction(db: Session, tx_id: int) -> dict:
    t = db.get(Transaction, tx_id)
    if not t or t.is_deleted:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan")
    return _tx_out(db, t)


def create_transaction(db: Session, payload: TransactionCreate) -> Any:
    _require_account(db, payload.account_id)
    _require_category(db, payload.category_id)

    if payload.purpose == "transfer":
        return _create_transfer(db, payload)

    if (
        payload.purpose == "reimbursable"
        and payload.direction == "income"
        and payload.linked_transaction_id is not None
    ):
        return _settle_reimbursement(db, payload)

    t = Transaction(
        account_id=payload.account_id,
        category_id=payload.category_id,
        direction=payload.direction,
        purpose=payload.purpose,
        status=payload.status,
        amount=payload.amount,
        description=payload.description,
        transaction_date=payload.transaction_date,
        external_id=payload.external_id,
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    return _tx_out(db, t)


def _settle_reimbursement(db: Session, payload: TransactionCreate) -> dict:
    original = db.get(Transaction, payload.linked_transaction_id)
    if not original or original.is_deleted:
        raise HTTPException(status_code=404, detail="Original transaction tidak ditemukan")
    if original.direction != "expense" or original.purpose != "reimbursable":
        raise HTTPException(status_code=422, detail="Linked transaction bukan reimbursable expense")
    if original.status == "reimbursed":
        raise HTTPException(status_code=409, detail="Expense sudah di-reimburse")

    receipt = Transaction(
        account_id=payload.account_id,
        category_id=payload.category_id if payload.category_id is not None else original.category_id,
        direction="income",
        purpose="reimbursable",
        status="settled",
        amount=payload.amount,
        description=payload.description,
        transaction_date=payload.transaction_date,
        external_id=payload.external_id,
        linked_transaction_id=original.id,
    )
    db.add(receipt)
    db.flush()
    original.linked_transaction_id = receipt.id
    original.status = "reimbursed"
    db.commit()
    db.refresh(receipt)
    db.refresh(original)
    return _tx_out(db, receipt)


def _create_transfer(db: Session, payload: TransactionCreate) -> dict:
    if not payload.transfer_to_account_id:
        raise HTTPException(status_code=422, detail="transfer_to_account_id wajib untuk transfer")
    _require_account(db, payload.transfer_to_account_id)
    if payload.account_id == payload.transfer_to_account_id:
        raise HTTPException(status_code=422, detail="Akun asal dan tujuan transfer harus berbeda")

    source = Transaction(
        account_id=payload.account_id,
        direction="expense",
        purpose="transfer",
        status="settled",
        amount=payload.amount,
        description=payload.description,
        transaction_date=payload.transaction_date,
        external_id=payload.external_id,
    )
    dest = Transaction(
        account_id=payload.transfer_to_account_id,
        direction="income",
        purpose="transfer",
        status="settled",
        amount=payload.amount,
        description=payload.description,
        transaction_date=payload.transaction_date,
    )
    db.add(source)
    db.add(dest)
    db.flush()
    source.linked_transaction_id = dest.id
    dest.linked_transaction_id = source.id
    db.commit()
    db.refresh(source)
    db.refresh(dest)
    return {"source": _tx_out(db, source), "destination": _tx_out(db, dest)}


def update_transaction(db: Session, tx_id: int, payload: TransactionUpdate) -> dict:
    t = db.get(Transaction, tx_id)
    if not t or t.is_deleted:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan")

    if payload.status is not None and payload.status != t.status:
        allowed = VALID_TRANSITIONS.get(t.status, set())
        if payload.status not in allowed:
            raise HTTPException(
                status_code=422,
                detail=f"Tidak bisa mengubah status dari '{t.status}' ke '{payload.status}'"
            )

    if "category_id" in payload.model_fields_set:
        _require_category(db, payload.category_id)
        t.category_id = payload.category_id

    updates = payload.model_dump(exclude_none=True, exclude={"category_id"})
    for k, v in updates.items():
        setattr(t, k, v)

    # A transfer is one logical operation represented by two linked rows.
    # Keep shared editable fields synchronized so balances and history cannot
    # silently diverge when either leg is edited.
    if t.purpose == "transfer" and t.linked_transaction_id:
        linked = db.get(Transaction, t.linked_transaction_id)
        if not linked or linked.is_deleted:
            raise HTTPException(status_code=409, detail="Pasangan transfer tidak ditemukan")
        for key in ("amount", "description", "transaction_date", "status"):
            if key in updates:
                setattr(linked, key, updates[key])
    db.commit()
    db.refresh(t)
    return _tx_out(db, t)


def delete_transaction(db: Session, tx_id: int) -> dict:
    t = db.get(Transaction, tx_id)
    if not t or t.is_deleted:
        raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan")

    if t.purpose == "transfer" and t.linked_transaction_id:
        linked = db.get(Transaction, t.linked_transaction_id)
        if linked and not linked.is_deleted:
            linked.is_deleted = True

    if t.purpose == "reimbursable" and t.direction == "income" and t.linked_transaction_id:
        original = db.get(Transaction, t.linked_transaction_id)
        if original and original.status == "reimbursed":
            original.status = "pending"

    t.is_deleted = True
    db.commit()
    return {"detail": "Transaction deleted"}


def _tx_out(db: Session, t: Transaction) -> dict:
    account = db.get(Account, t.account_id)
    cat = db.get(FinanceCategory, t.category_id) if t.category_id else None
    linked_summary = None
    if t.linked_transaction_id:
        lt = db.get(Transaction, t.linked_transaction_id)
        if lt:
            lt_account = db.get(Account, lt.account_id)
            linked_summary = {
                "id": lt.id,
                "direction": lt.direction,
                "account_id": lt.account_id,
                "account_name": lt_account.name if lt_account else "",
                "amount": lt.amount,
            }
    return {
        "id": t.id,
        "account_id": t.account_id,
        "account_name": account.name if account else "",
        "category_id": t.category_id,
        "category_name": cat.name if cat else None,
        "linked_transaction_id": t.linked_transaction_id,
        "linked_transaction": linked_summary,
        "direction": t.direction,
        "purpose": t.purpose,
        "status": t.status,
        "amount": t.amount,
        "description": t.description,
        "transaction_date": t.transaction_date,
        "external_id": t.external_id,
        "is_deleted": t.is_deleted,
        "created_at": t.created_at,
        "updated_at": t.updated_at,
    }


def _require_account(db: Session, account_id: int) -> None:
    a = db.get(Account, account_id)
    if not a:
        raise HTTPException(status_code=404, detail=f"Account {account_id} tidak ditemukan")


def _require_category(db: Session, category_id: int | None) -> None:
    if category_id is not None and not db.get(FinanceCategory, category_id):
        raise HTTPException(status_code=404, detail=f"Kategori {category_id} tidak ditemukan")


# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------

SUMMARY_STATUSES = ("settled", "reimbursed")
EXCLUDED_PURPOSES = ("transfer", "cancelled")


def get_summary(db: Session, month: str, account_id: int | None = None) -> dict:
    try:
        year, mon = int(month[:4]), int(month[5:7])
        from calendar import monthrange
        _, last_day = monthrange(year, mon)
        date_from = date(year, mon, 1)
        date_to = date(year, mon, last_day)
    except Exception:
        raise HTTPException(status_code=422, detail="Format month harus YYYY-MM")

    base_conds = [
        Transaction.is_deleted.is_(False),
        Transaction.transaction_date >= date_from,
        Transaction.transaction_date <= date_to,
        Transaction.purpose != "transfer",
    ]
    if account_id:
        base_conds.append(Transaction.account_id == account_id)

    settled_conds = base_conds + [Transaction.status.in_(SUMMARY_STATUSES)]

    income_total = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            *settled_conds, Transaction.direction == "income"
        )
    ) or 0

    expense_total = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            *settled_conds, Transaction.direction == "expense"
        )
    ) or 0

    outstanding = db.scalar(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            *base_conds,
            Transaction.purpose == "reimbursable",
            Transaction.direction == "expense",
            Transaction.status == "pending",
        )
    ) or 0

    by_cat_rows = db.execute(
        select(
            Transaction.category_id,
            Transaction.direction,
            func.sum(Transaction.amount).label("total"),
        )
        .where(*settled_conds)
        .group_by(Transaction.category_id, Transaction.direction)
    ).all()

    by_cat = []
    cat_cache: dict[int, str] = {}
    for row in by_cat_rows:
        name = None
        if row.category_id:
            if row.category_id not in cat_cache:
                c = db.get(FinanceCategory, row.category_id)
                cat_cache[row.category_id] = c.name if c else "?"
            name = cat_cache[row.category_id]
        by_cat.append({
            "category_id": row.category_id,
            "category_name": name,
            "direction": row.direction,
            "total": row.total,
        })

    return {
        "month": month,
        "account_id": account_id,
        "total_income": income_total,
        "total_expense": expense_total,
        "net": income_total - expense_total,
        "outstanding_receivables": outstanding,
        "by_category": by_cat,
    }


# ---------------------------------------------------------------------------
# Import
# ---------------------------------------------------------------------------

def preview_import(db: Session, payload: ImportPreviewRequest) -> dict:
    _require_account(db, payload.account_id)
    parsed = parse_rows(payload.rows)
    result_rows = []
    dup_count = cashflow_count = new_cat_count = 0

    for p in parsed:
        is_dup = False
        cat_id = None
        cat_is_new = False

        if p.get("external_id"):
            existing = db.scalar(
                select(Transaction).where(
                    Transaction.external_id == p["external_id"],
                    Transaction.is_deleted.is_(False),
                )
            )
            if existing:
                is_dup = True
                dup_count += 1

        cat_name = p.get("category_name")
        if cat_name:
            cat = db.scalar(select(FinanceCategory).where(FinanceCategory.name == cat_name))
            if cat:
                cat_id = cat.id
            else:
                cat_is_new = True
                new_cat_count += 1

        is_cashflow = p.get("is_cashflow", False)
        if is_cashflow:
            cashflow_count += 1

        result_rows.append({
            "source_index": p["source_index"],
            "external_id": p.get("external_id"),
            "transaction_date": p.get("transaction_date"),
            "direction": p.get("direction"),
            "purpose": p.get("purpose"),
            "proposed_status": p.get("proposed_status"),
            "amount": p.get("amount"),
            "description": p.get("description", ""),
            "category_name": cat_name,
            "category_id": cat_id,
            "category_is_new": cat_is_new,
            "is_duplicate": is_dup,
            "is_cashflow": is_cashflow,
            "warnings": p.get("warnings", []),
        })

    return {
        "rows": result_rows,
        "duplicate_count": dup_count,
        "cashflow_count": cashflow_count,
        "new_category_count": new_cat_count,
    }


def commit_import(db: Session, payload: ImportCommitRequest) -> dict:
    _require_account(db, payload.account_id)
    parsed = parse_rows(payload.rows)

    batch = ImportBatch(
        filename=payload.filename,
        account_id=payload.account_id,
        notes=payload.notes,
        total_rows=len(parsed),
    )
    db.add(batch)
    db.flush()

    inserted = skipped = errors = 0

    for p in parsed:
        outcome = "inserted"
        warnings_str = "; ".join(p.get("warnings", []))
        tx_id = None

        try:
            if p.get("error"):
                errors += 1
                outcome = "error"
                db.add(ImportBatchRow(
                    batch_id=batch.id,
                    source_index=p["source_index"],
                    external_id=p.get("external_id"),
                    outcome="error",
                    warnings=p["error"],
                ))
                continue

            if p.get("external_id"):
                dup = db.scalar(
                    select(Transaction).where(
                        Transaction.external_id == p["external_id"],
                        Transaction.is_deleted.is_(False),
                    )
                )
                if dup:
                    skipped += 1
                    outcome = "skipped"
                    db.add(ImportBatchRow(
                        batch_id=batch.id,
                        source_index=p["source_index"],
                        external_id=p.get("external_id"),
                        transaction_id=dup.id,
                        outcome="skipped",
                        warnings=warnings_str,
                    ))
                    continue

            cat_id = None
            cat_name = p.get("category_name")
            if cat_name:
                cat = db.scalar(select(FinanceCategory).where(FinanceCategory.name == cat_name))
                if not cat:
                    cat = FinanceCategory(name=cat_name, direction="both")
                    db.add(cat)
                    db.flush()
                cat_id = cat.id

            tx = Transaction(
                account_id=payload.account_id,
                category_id=cat_id,
                direction=p["direction"],
                purpose=p.get("purpose", "personal"),
                status=p.get("proposed_status", "settled"),
                amount=p["amount"],
                description=p.get("description", ""),
                transaction_date=p["transaction_date"],
                external_id=p.get("external_id"),
            )
            db.add(tx)
            db.flush()
            tx_id = tx.id
            inserted += 1

        except Exception as exc:
            errors += 1
            outcome = "error"
            warnings_str = str(exc)

        db.add(ImportBatchRow(
            batch_id=batch.id,
            source_index=p["source_index"],
            external_id=p.get("external_id"),
            transaction_id=tx_id,
            outcome=outcome,
            warnings=warnings_str,
        ))

    batch.inserted_rows = inserted
    batch.skipped_rows = skipped
    batch.error_rows = errors
    db.commit()
    db.refresh(batch)
    return _batch_out(batch, include_rows=False)


def list_batches(db: Session) -> list[dict]:
    batches = db.scalars(select(ImportBatch).order_by(ImportBatch.created_at.desc())).all()
    return [_batch_out(b, include_rows=False) for b in batches]


def get_batch(db: Session, batch_id: int) -> dict:
    b = db.get(ImportBatch, batch_id)
    if not b:
        raise HTTPException(status_code=404, detail="Import batch tidak ditemukan")
    return _batch_out(b, include_rows=True)


def _batch_out(b: ImportBatch, include_rows: bool = False) -> dict:
    result = {
        "id": b.id,
        "filename": b.filename,
        "account_id": b.account_id,
        "total_rows": b.total_rows,
        "inserted_rows": b.inserted_rows,
        "skipped_rows": b.skipped_rows,
        "error_rows": b.error_rows,
        "notes": b.notes,
        "created_at": b.created_at,
    }
    if include_rows:
        result["rows"] = [
            {
                "source_index": r.source_index,
                "external_id": r.external_id,
                "transaction_id": r.transaction_id,
                "outcome": r.outcome,
                "warnings": r.warnings,
            }
            for r in b.rows
        ]
    return result
