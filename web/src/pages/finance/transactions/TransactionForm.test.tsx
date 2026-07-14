import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { financeTransactions, type Account, type FinanceCategory, type Transaction } from '../../../api/finance'
import { TransactionForm } from './TransactionForm'

vi.mock('../../../api/finance', async () => {
  const actual = await vi.importActual<typeof import('../../../api/finance')>('../../../api/finance')
  return {
    ...actual,
    financeTransactions: {
      ...actual.financeTransactions,
      create: vi.fn(),
      update: vi.fn(),
    },
  }
})

const account: Account = {
  id: 1, name: 'Cash', account_type: 'cash', currency: 'IDR', initial_balance: 0,
  balance: 100_000, color: '#000000', is_active: true, sort_order: 0,
  created_at: '', updated_at: '',
}

const category: FinanceCategory = {
  id: 7, name: 'Food', direction: 'expense', color: '#000000', is_active: true,
  created_at: '', updated_at: '',
}

const transaction: Transaction = {
  id: 10, account_id: account.id, account_name: account.name, category_id: category.id,
  category_name: category.name, linked_transaction_id: null, linked_transaction: null,
  direction: 'expense', purpose: 'personal', status: 'settled', amount: 50_000,
  description: 'Lunch', transaction_date: '2026-07-14', external_id: null,
  is_deleted: false, created_at: '', updated_at: '',
}

describe('TransactionForm', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sends null when an existing category is cleared', async () => {
    vi.mocked(financeTransactions.update).mockResolvedValue({ ...transaction, category_id: null, category_name: null })
    const user = userEvent.setup()
    render(
      <TransactionForm
        accounts={[account]}
        categories={[category]}
        initial={transaction}
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    await user.selectOptions(screen.getByLabelText('Kategori'), '')
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))

    await waitFor(() => expect(financeTransactions.update).toHaveBeenCalledWith(
      transaction.id,
      expect.objectContaining({ category_id: null }),
    ))
  })
})
