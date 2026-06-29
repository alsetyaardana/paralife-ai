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

  it('shows outstanding banner when receivables > 0', async () => {
    setup()
    await waitFor(() => {
      expect(screen.getByText(/reimbursement outstanding/i)).toBeInTheDocument()
    })
  })
})
