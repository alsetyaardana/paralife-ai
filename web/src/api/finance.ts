import { apiDelete, apiFetch, apiGet, apiPost, apiPut } from './client'

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export type AccountType = 'cash' | 'bank' | 'e-wallet' | 'credit' | 'investment' | 'other'
export type Currency = 'IDR' | 'USD' | 'EUR'
export type Direction = 'income' | 'expense'
export type Purpose = 'personal' | 'reimbursable' | 'transfer'
export type TxStatus = 'pending' | 'settled' | 'cancelled' | 'reimbursed'
export type CategoryDirection = 'income' | 'expense' | 'both'

// ---------------------------------------------------------------------------
// Account
// ---------------------------------------------------------------------------

export interface Account {
  id: number
  name: string
  account_type: AccountType
  currency: Currency
  initial_balance: number
  balance: number
  color: string
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export interface AccountCreate {
  name: string
  account_type: AccountType
  currency?: Currency
  initial_balance?: number
  color?: string
  sort_order?: number
}

export interface AccountUpdate {
  name?: string
  account_type?: AccountType
  currency?: Currency
  initial_balance?: number
  color?: string
  sort_order?: number
  is_active?: boolean
}

export const financeAccounts = {
  list: (signal?: AbortSignal) =>
    apiGet<Account[]>('/api/ardfinance/accounts/', signal),

  get: (id: number, signal?: AbortSignal) =>
    apiGet<Account>(`/api/ardfinance/accounts/${id}/`, signal),

  create: (payload: AccountCreate) =>
    apiPost<Account>('/api/ardfinance/accounts/', payload),

  update: (id: number, payload: AccountUpdate) =>
    apiPut<Account>(`/api/ardfinance/accounts/${id}/`, payload),

  archive: (id: number) =>
    apiDelete<{ detail: string }>(`/api/ardfinance/accounts/${id}/`),
}

// ---------------------------------------------------------------------------
// Category
// ---------------------------------------------------------------------------

export interface FinanceCategory {
  id: number
  name: string
  direction: CategoryDirection
  color: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface CategoryCreate {
  name: string
  direction: CategoryDirection
  color?: string
}

export interface CategoryUpdate {
  name?: string
  direction?: CategoryDirection
  color?: string
  is_active?: boolean
}

export const financeCategories = {
  list: (direction?: CategoryDirection, signal?: AbortSignal) => {
    const url = direction
      ? `/api/ardfinance/categories/?direction=${direction}`
      : '/api/ardfinance/categories/'
    return apiGet<FinanceCategory[]>(url, signal)
  },

  create: (payload: CategoryCreate) =>
    apiPost<FinanceCategory>('/api/ardfinance/categories/', payload),

  update: (id: number, payload: CategoryUpdate) =>
    apiPut<FinanceCategory>(`/api/ardfinance/categories/${id}/`, payload),

  archive: (id: number) =>
    apiDelete<{ detail: string }>(`/api/ardfinance/categories/${id}/`),
}

// ---------------------------------------------------------------------------
// Budget
// ---------------------------------------------------------------------------

export interface Budget {
  id: number
  category_id: number | null
  category_name: string | null
  monthly_amount: number
  created_at: string
  updated_at: string
}

export interface BudgetCreate {
  category_id?: number | null
  monthly_amount: number
}

export interface BudgetUpdate {
  monthly_amount?: number
}

export interface BudgetStatus {
  budget_id: number
  category_id: number | null
  category_name: string | null
  month: string
  monthly_amount: number
  spent: number
  remaining: number
  days_remaining_in_month: number
  daily_remaining_allowance: number | null
  is_over_budget: boolean
}

export const financeBudgets = {
  list: (signal?: AbortSignal) =>
    apiGet<Budget[]>('/api/ardfinance/budgets/', signal),

  create: (payload: BudgetCreate) =>
    apiPost<Budget>('/api/ardfinance/budgets/', payload),

  update: (id: number, payload: BudgetUpdate) =>
    apiPut<Budget>(`/api/ardfinance/budgets/${id}/`, payload),

  delete: (id: number) =>
    apiDelete<{ detail: string }>(`/api/ardfinance/budgets/${id}/`),

  status: (month?: string, signal?: AbortSignal) => {
    const url = month
      ? `/api/ardfinance/budgets/status/?month=${month}`
      : '/api/ardfinance/budgets/status/'
    return apiGet<BudgetStatus[]>(url, signal)
  },
}

// ---------------------------------------------------------------------------
// Transaction
// ---------------------------------------------------------------------------

export interface LinkedTransactionSummary {
  id: number
  direction: Direction
  account_id: number
  account_name: string
  amount: number
}

export interface Transaction {
  id: number
  account_id: number
  account_name: string
  category_id: number | null
  category_name: string | null
  linked_transaction_id: number | null
  linked_transaction: LinkedTransactionSummary | null
  direction: Direction
  purpose: Purpose
  status: TxStatus
  amount: number
  description: string
  transaction_date: string
  external_id: string | null
  is_deleted: boolean
  created_at: string
  updated_at: string
}

export interface TransactionCreate {
  account_id: number
  category_id?: number | null
  direction: Direction
  purpose: Purpose
  status: TxStatus
  amount: number
  description?: string
  transaction_date: string
  external_id?: string | null
  transfer_to_account_id?: number | null
  linked_transaction_id?: number | null
}

export interface TransactionUpdate {
  category_id?: number | null
  status?: TxStatus
  description?: string
  transaction_date?: string
  amount?: number
}

export interface TransactionFilters {
  account_id?: number
  direction?: Direction | ''
  purpose?: Purpose | ''
  status?: TxStatus | ''
  category_id?: number
  uncategorized?: boolean
  date_from?: string
  date_to?: string
  page?: number
  page_size?: number
}

export interface PaginatedTransactions {
  items: Transaction[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

export type TransferResult = { source: Transaction; destination: Transaction }

function buildTxQuery(filters: TransactionFilters): string {
  const p = new URLSearchParams()
  if (filters.account_id) p.set('account_id', String(filters.account_id))
  if (filters.direction) p.set('direction', filters.direction)
  if (filters.purpose) p.set('purpose', filters.purpose)
  if (filters.status) p.set('status', filters.status)
  if (filters.uncategorized) {
    p.set('uncategorized', 'true')
  } else if (filters.category_id) {
    p.set('category_id', String(filters.category_id))
  }
  if (filters.date_from) p.set('date_from', filters.date_from)
  if (filters.date_to) p.set('date_to', filters.date_to)
  if (filters.page) p.set('page', String(filters.page))
  if (filters.page_size) p.set('page_size', String(filters.page_size))
  const qs = p.toString()
  return qs ? `?${qs}` : ''
}

export const financeTransactions = {
  list: (filters: TransactionFilters = {}, signal?: AbortSignal) =>
    apiGet<PaginatedTransactions>(
      `/api/ardfinance/transactions/${buildTxQuery(filters)}`,
      signal,
    ),

  get: (id: number, signal?: AbortSignal) =>
    apiGet<Transaction>(`/api/ardfinance/transactions/${id}/`, signal),

  create: (payload: TransactionCreate) =>
    apiPost<Transaction | TransferResult>('/api/ardfinance/transactions/', payload),

  update: (id: number, payload: TransactionUpdate) =>
    apiPut<Transaction>(`/api/ardfinance/transactions/${id}/`, payload),

  delete: (id: number) =>
    apiDelete<{ detail: string }>(`/api/ardfinance/transactions/${id}/`),
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------

export interface CategorySummaryItem {
  category_id: number | null
  category_name: string | null
  direction: Direction
  total: number
}

export interface FinanceSummary {
  month: string
  account_id: number | null
  total_income: number
  total_expense: number
  net: number
  outstanding_receivables: number
  by_category: CategorySummaryItem[]
}

export const financeSummary = {
  get: (month: string, account_id?: number, signal?: AbortSignal) => {
    const p = new URLSearchParams({ month })
    if (account_id) p.set('account_id', String(account_id))
    return apiGet<FinanceSummary>(`/api/ardfinance/summary/?${p}`, signal)
  },
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export interface ImportPreviewRow {
  source_index: number
  external_id: string | null
  transaction_date: string | null
  direction: Direction | null
  purpose: Purpose | null
  proposed_status: TxStatus | null
  amount: number | null
  description: string
  category_name: string | null
  category_id: number | null
  category_is_new: boolean
  is_duplicate: boolean
  is_cashflow: boolean
  warnings: string[]
}

export interface ImportPreviewResponse {
  rows: ImportPreviewRow[]
  duplicate_count: number
  cashflow_count: number
  new_category_count: number
}

export interface ImportCommitRow {
  source_index: number
  external_id?: string | null
  transaction_date: string
  direction: Direction
  purpose: Purpose
  status: TxStatus
  amount: number
  description?: string
  category_name?: string | null
}

export interface ImportBatchRow {
  source_index: number
  external_id: string | null
  transaction_id: number | null
  outcome: string
  warnings: string
}

export interface ImportBatch {
  id: number
  filename: string
  account_id: number | null
  total_rows: number
  inserted_rows: number
  skipped_rows: number
  error_rows: number
  notes: string
  created_at: string
}

export interface ImportBatchDetail extends ImportBatch {
  rows: ImportBatchRow[]
}

export const financeImport = {
  preview: (payload: { account_id: number; rows: Record<string, unknown>[] }) =>
    apiPost<ImportPreviewResponse>('/api/ardfinance/import/preview/', payload),

  previewFile: (file: File, accountId: number): Promise<ImportPreviewResponse> => {
    const fd = new FormData()
    fd.append('file', file)
    fd.append('account_id', String(accountId))
    return apiFetch<ImportPreviewResponse>('/api/ardfinance/import/preview/', {
      method: 'POST',
      body: fd,
    })
  },

  commit: (payload: {
    account_id: number
    rows: ImportCommitRow[]
    filename?: string
    notes?: string
  }) => apiPost<ImportBatch>('/api/ardfinance/import/commit/', payload),

  listBatches: (signal?: AbortSignal) =>
    apiGet<ImportBatch[]>('/api/ardfinance/import/batches/', signal),

  getBatch: (id: number, signal?: AbortSignal) =>
    apiGet<ImportBatchDetail>(`/api/ardfinance/import/batches/${id}/`, signal),
}
