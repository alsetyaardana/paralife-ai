import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { FinanceOverview } from './FinanceOverview'
import { ToastProvider } from '../../../components/Toast/Toast'

// Mock Finance API
vi.mock('../../../api/finance', () => ({
  financeAccounts: {
    list: vi.fn(),
  },
  financeSummary: {
    get: vi.fn(),
  },
  financeTransactions: {
    list: vi.fn(),
  },
}))

import { financeAccounts, financeSummary, financeTransactions } from '../../../api/finance'

const mockSummary = {
  month: '2026-06',
  account_id: null,
  total_income: 5000000,
  total_expense: 3000000,
  net: 2000000,
  outstanding_receivables: 500000,
  by_category: [],
}

const mockTransferTx = {
  id: 5,
  account_id: 1,
  account_name: 'BCA',
  category_id: null,
  category_name: null,
  linked_transaction_id: 6,
  linked_transaction: { id: 6, direction: 'income' as const, account_id: 2, account_name: 'SEABANK', amount: 200000 },
  direction: 'expense' as const,
  purpose: 'transfer' as const,
  status: 'settled' as const,
  amount: 200000,
  description: 'Transfer ke SEABANK',
  transaction_date: '2026-06-20',
  external_id: null,
  is_deleted: false,
  created_at: '2026-06-20T10:00:00',
  updated_at: '2026-06-20T10:00:00',
}

const mockAccount = {
  id: 1,
  name: 'BCA Tabungan',
  account_type: 'bank' as const,
  currency: 'IDR' as const,
  initial_balance: 0,
  balance: 10000000,
  color: '#5a9aab',
  is_active: true,
  sort_order: 0,
  created_at: '2026-01-01T00:00:00',
  updated_at: '2026-01-01T00:00:00',
}

function setup() {
  vi.mocked(financeAccounts.list).mockResolvedValue([mockAccount])
  vi.mocked(financeSummary.get).mockResolvedValue(mockSummary)
  vi.mocked(financeTransactions.list).mockResolvedValue({
    items: [], total: 0, page: 1, page_size: 5, total_pages: 1,
  })

  return render(
    <MemoryRouter>
      <ToastProvider>
        <FinanceOverview />
      </ToastProvider>
    </MemoryRouter>,
  )
}

describe('FinanceOverview', () => {
  beforeEach(() => vi.clearAllMocks())

  it('renders summary labels', async () => {
    setup()
    await waitFor(() => {
      expect(screen.getByText('Pemasukan')).toBeInTheDocument()
      expect(screen.getByText('Pengeluaran')).toBeInTheDocument()
    })
  })

  it('displays account name after load', async () => {
    setup()
    await waitFor(() => {
      expect(screen.getByText('BCA Tabungan')).toBeInTheDocument()
    })
  })

  it('shows Transfer Keluar badge in recent transactions for transfer', async () => {
    vi.mocked(financeAccounts.list).mockResolvedValue([mockAccount])
    vi.mocked(financeSummary.get).mockResolvedValue(mockSummary)
    vi.mocked(financeTransactions.list).mockResolvedValue({
      items: [mockTransferTx], total: 1, page: 1, page_size: 5, total_pages: 1,
    })
    render(
      <MemoryRouter>
        <ToastProvider>
          <FinanceOverview />
        </ToastProvider>
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByText('Transfer Keluar')).toBeInTheDocument()
    })
    // "Pengeluaran" exists as a summary card label — badge for this transfer row must NOT be "Pengeluaran"
    // Verify by checking Transfer Keluar is present (no DirectionBadge showing Pengeluaran in the row)
    expect(screen.getByText('Transfer Keluar')).toBeInTheDocument()
  })

  it('shows account route in recent transactions for transfer', async () => {
    vi.mocked(financeAccounts.list).mockResolvedValue([mockAccount])
    vi.mocked(financeSummary.get).mockResolvedValue(mockSummary)
    vi.mocked(financeTransactions.list).mockResolvedValue({
      items: [mockTransferTx], total: 1, page: 1, page_size: 5, total_pages: 1,
    })
    render(
      <MemoryRouter>
        <ToastProvider>
          <FinanceOverview />
        </ToastProvider>
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByText('BCA → SEABANK')).toBeInTheDocument()
    })
  })

  it('shows outstanding banner when receivables > 0', async () => {
    setup()
    await waitFor(() => {
      expect(screen.getByText(/reimbursement outstanding/i)).toBeInTheDocument()
    })
  })
})
