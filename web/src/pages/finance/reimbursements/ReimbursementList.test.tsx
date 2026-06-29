import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ReimbursementList } from './ReimbursementList'
import { ToastProvider } from '../../../components/Toast/Toast'

vi.mock('../../../api/finance', () => ({
  financeTransactions: { list: vi.fn() },
  financeAccounts: { list: vi.fn() },
}))

import { financeTransactions, financeAccounts } from '../../../api/finance'

const pendingTx = {
  id: 10,
  account_id: 1,
  account_name: 'BCA',
  category_id: null,
  category_name: null,
  linked_transaction_id: null,
  linked_transaction: null,
  direction: 'expense' as const,
  purpose: 'reimbursable' as const,
  status: 'pending' as const,
  amount: 200000,
  description: 'Tiket konferensi',
  transaction_date: '2026-06-10',
  external_id: null,
  is_deleted: false,
  created_at: '2026-06-10T00:00:00',
  updated_at: '2026-06-10T00:00:00',
}

function setup() {
  vi.mocked(financeTransactions.list).mockImplementation((filters) => {
    if (filters?.status === 'pending') {
      return Promise.resolve({ items: [pendingTx], total: 1, page: 1, page_size: 50, total_pages: 1 })
    }
    return Promise.resolve({ items: [], total: 0, page: 1, page_size: 50, total_pages: 1 })
  })
  vi.mocked(financeAccounts.list).mockResolvedValue([])
}

describe('ReimbursementList', () => {
  beforeEach(() => { vi.clearAllMocks(); setup() })

  it('renders pending transaction', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <ReimbursementList />
        </ToastProvider>
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByText('Tiket konferensi')).toBeInTheDocument()
    })
  })

  it('shows outstanding amount', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <ReimbursementList />
        </ToastProvider>
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByText(/outstanding/i)).toBeInTheDocument()
    })
  })

  it('shows Settle button for pending items', async () => {
    render(
      <MemoryRouter>
        <ToastProvider>
          <ReimbursementList />
        </ToastProvider>
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByText('Settle')).toBeInTheDocument()
    })
  })
})
