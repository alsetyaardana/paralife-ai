import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { TransactionList } from './TransactionList'
import { ToastProvider } from '../../../components/Toast/Toast'

vi.mock('../../../api/finance', () => ({
  financeAccounts: { list: vi.fn() },
  financeCategories: { list: vi.fn() },
  financeTransactions: { list: vi.fn(), create: vi.fn() },
}))

import { financeAccounts, financeCategories, financeTransactions } from '../../../api/finance'

const mockTx = {
  id: 1,
  account_id: 1,
  account_name: 'BCA',
  category_id: null,
  category_name: null,
  linked_transaction_id: null,
  linked_transaction: null,
  direction: 'expense' as const,
  purpose: 'personal' as const,
  status: 'settled' as const,
  amount: 150000,
  description: 'Makan siang',
  transaction_date: '2026-06-15',
  external_id: null,
  is_deleted: false,
  created_at: '2026-06-15T12:00:00',
  updated_at: '2026-06-15T12:00:00',
}

function setup() {
  vi.mocked(financeAccounts.list).mockResolvedValue([])
  vi.mocked(financeCategories.list).mockResolvedValue([])
  vi.mocked(financeTransactions.list).mockResolvedValue({
    items: [mockTx],
    total: 1,
    page: 1,
    page_size: 20,
    total_pages: 1,
  })

  return render(
    <MemoryRouter>
      <ToastProvider>
        <TransactionList />
      </ToastProvider>
    </MemoryRouter>,
  )
}

describe('TransactionList', () => {
  beforeEach(() => vi.clearAllMocks())

  it('renders transaction description', async () => {
    setup()
    await waitFor(() => {
      expect(screen.getByText('Makan siang')).toBeInTheDocument()
    })
  })

  it('shows total count', async () => {
    setup()
    await waitFor(() => {
      expect(screen.getByText(/1 transaksi/)).toBeInTheDocument()
    })
  })

  it('shows empty state when no transactions', async () => {
    vi.mocked(financeAccounts.list).mockResolvedValue([])
    vi.mocked(financeCategories.list).mockResolvedValue([])
    vi.mocked(financeTransactions.list).mockResolvedValue({
      items: [], total: 0, page: 1, page_size: 20, total_pages: 1,
    })
    render(
      <MemoryRouter>
        <ToastProvider>
          <TransactionList />
        </ToastProvider>
      </MemoryRouter>,
    )
    await waitFor(() => {
      expect(screen.getByText(/belum ada transaksi/i)).toBeInTheDocument()
    })
  })

  it('opens add drawer on button click', async () => {
    setup()
    await waitFor(() => screen.getByText('Makan siang'))
    fireEvent.click(screen.getByText('Tambah'))
    expect(screen.getByText('Tambah Transaksi')).toBeInTheDocument()
  })
})
