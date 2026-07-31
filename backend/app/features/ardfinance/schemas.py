from __future__ import annotations

from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, field_validator


# ---------------------------------------------------------------------------
# Account
# ---------------------------------------------------------------------------

class AccountCreate(BaseModel):
    name: str
    account_type: str = "bank"
    currency: str = "IDR"
    initial_balance: int = 0
    color: str = "#565b89"
    sort_order: int = 0

    @field_validator("account_type")
    @classmethod
    def validate_type(cls, v: str) -> str:
        if v not in ("cash", "bank", "e-wallet", "credit", "investment", "other"):
            raise ValueError("account_type tidak valid")
        return v

    @field_validator("currency")
    @classmethod
    def validate_currency(cls, v: str) -> str:
        if v not in ("IDR", "USD", "EUR"):
            raise ValueError("currency tidak valid")
        return v


class AccountUpdate(BaseModel):
    name: str | None = None
    account_type: str | None = None
    currency: str | None = None
    initial_balance: int | None = None
    color: str | None = None
    sort_order: int | None = None
    is_active: bool | None = None

    @field_validator("account_type")
    @classmethod
    def validate_type(cls, v: str | None) -> str | None:
        if v is not None and v not in ("cash", "bank", "e-wallet", "credit", "investment", "other"):
            raise ValueError("account_type tidak valid")
        return v


class AccountOut(BaseModel):
    id: int
    name: str
    account_type: str
    currency: str
    initial_balance: int
    balance: int
    color: str
    is_active: bool
    sort_order: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# FinanceCategory
# ---------------------------------------------------------------------------

class CategoryCreate(BaseModel):
    name: str
    direction: str = "both"
    color: str = "#565b89"

    @field_validator("direction")
    @classmethod
    def validate_direction(cls, v: str) -> str:
        if v not in ("income", "expense", "both"):
            raise ValueError("direction tidak valid")
        return v


class CategoryUpdate(BaseModel):
    name: str | None = None
    direction: str | None = None
    color: str | None = None
    is_active: bool | None = None

    @field_validator("direction")
    @classmethod
    def validate_direction(cls, v: str | None) -> str | None:
        if v is not None and v not in ("income", "expense", "both"):
            raise ValueError("direction tidak valid")
        return v


class CategoryOut(BaseModel):
    id: int
    name: str
    direction: str
    color: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Budget
# ---------------------------------------------------------------------------

class BudgetCreate(BaseModel):
    category_id: int | None = None
    monthly_amount: int

    @field_validator("monthly_amount")
    @classmethod
    def validate_monthly_amount(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("monthly_amount harus > 0")
        return v


class BudgetUpdate(BaseModel):
    monthly_amount: int | None = None

    @field_validator("monthly_amount")
    @classmethod
    def validate_monthly_amount(cls, v: int | None) -> int | None:
        if v is not None and v <= 0:
            raise ValueError("monthly_amount harus > 0")
        return v


class BudgetOut(BaseModel):
    id: int
    category_id: int | None
    category_name: str | None
    monthly_amount: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class BudgetStatusOut(BaseModel):
    budget_id: int
    category_id: int | None
    category_name: str | None
    month: str
    monthly_amount: int
    spent: int
    remaining: int
    days_remaining_in_month: int
    daily_remaining_allowance: int | None
    is_over_budget: bool


# ---------------------------------------------------------------------------
# Transaction
# ---------------------------------------------------------------------------

class TransactionCreate(BaseModel):
    account_id: int
    category_id: int | None = None
    direction: str
    purpose: str = "personal"
    status: str = "settled"
    amount: int
    description: str = ""
    transaction_date: date
    external_id: str | None = None
    transfer_to_account_id: int | None = None
    linked_transaction_id: int | None = None

    @field_validator("direction")
    @classmethod
    def validate_direction(cls, v: str) -> str:
        if v not in ("income", "expense"):
            raise ValueError("direction tidak valid")
        return v

    @field_validator("purpose")
    @classmethod
    def validate_purpose(cls, v: str) -> str:
        if v not in ("personal", "reimbursable", "transfer"):
            raise ValueError("purpose tidak valid")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        if v not in ("pending", "settled", "cancelled", "reimbursed"):
            raise ValueError("status tidak valid")
        return v

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, v: int) -> int:
        if v <= 0:
            raise ValueError("amount harus > 0")
        return v


class TransactionUpdate(BaseModel):
    category_id: int | None = None
    status: str | None = None
    description: str | None = None
    transaction_date: date | None = None
    amount: int | None = None

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str | None) -> str | None:
        if v is not None and v not in ("pending", "settled", "cancelled", "reimbursed"):
            raise ValueError("status tidak valid")
        return v

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, v: int | None) -> int | None:
        if v is not None and v <= 0:
            raise ValueError("amount harus > 0")
        return v


class LinkedTransactionSummary(BaseModel):
    id: int
    direction: str
    account_id: int
    account_name: str
    amount: int

    model_config = {"from_attributes": True}


class TransactionOut(BaseModel):
    id: int
    account_id: int
    account_name: str
    category_id: int | None
    category_name: str | None
    linked_transaction_id: int | None
    linked_transaction: LinkedTransactionSummary | None
    direction: str
    purpose: str
    status: str
    amount: int
    description: str
    transaction_date: date
    external_id: str | None
    is_deleted: bool
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class PaginatedTransactions(BaseModel):
    items: list[TransactionOut]
    total: int
    page: int
    page_size: int
    total_pages: int


# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------

class CategorySummaryItem(BaseModel):
    category_id: int | None
    category_name: str | None
    direction: str
    total: int


class SummaryOut(BaseModel):
    month: str
    account_id: int | None
    total_income: int
    total_expense: int
    net: int
    outstanding_receivables: int
    by_category: list[CategorySummaryItem]


# ---------------------------------------------------------------------------
# Import
# ---------------------------------------------------------------------------

class ImportPreviewRow(BaseModel):
    source_index: int
    external_id: str | None
    transaction_date: date | None
    direction: str | None
    purpose: str | None
    proposed_status: str | None
    amount: int | None
    description: str
    category_name: str | None
    category_id: int | None
    category_is_new: bool
    is_duplicate: bool
    is_cashflow: bool
    warnings: list[str]


class ImportPreviewRequest(BaseModel):
    account_id: int
    rows: list[dict[str, Any]]


class ImportPreviewResponse(BaseModel):
    rows: list[ImportPreviewRow]
    duplicate_count: int
    cashflow_count: int
    new_category_count: int


class ImportCommitRequest(BaseModel):
    account_id: int
    rows: list[dict[str, Any]]
    filename: str = ""
    notes: str = ""


class ImportBatchRowOut(BaseModel):
    source_index: int
    external_id: str | None
    transaction_id: int | None
    outcome: str
    warnings: str

    model_config = {"from_attributes": True}


class ImportBatchOut(BaseModel):
    id: int
    filename: str
    account_id: int | None
    total_rows: int
    inserted_rows: int
    skipped_rows: int
    error_rows: int
    notes: str
    created_at: datetime

    model_config = {"from_attributes": True}


class ImportBatchDetailOut(ImportBatchOut):
    rows: list[ImportBatchRowOut]
