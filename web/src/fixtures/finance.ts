/**
 * Finance fixture data — isolated mock adapter for M15 PoC.
 * Replace the fetchTransactions import with the real API adapter in M17.
 */

export type TransactionDirection = 'INCOME' | 'EXPENSE' | 'TRANSFER'
export type TransactionStatus = 'SETTLED' | 'PENDING' | 'CANCELLED'
export type TransactionPurpose = 'OPERATIONAL' | 'PERSONAL' | 'TRANSFER' | 'REIMBURSABLE' | 'CASHFLOW'

export interface FixtureTransaction {
  id: number
  date: string
  description: string
  amount: number
  direction: TransactionDirection
  status: TransactionStatus
  purpose: TransactionPurpose
  category: string
  account: string
  counterparty: string | null
  note: string | null
}

const ACCOUNTS = ['BCA Utama', 'Mandiri Gaji', 'Dana']
const CATEGORIES = ['Makan & Minum', 'Transportasi', 'Tagihan', 'Belanja', 'Gaji', 'Freelance', 'Transfer Internal']

const raw: Omit<FixtureTransaction, 'id'>[] = [
  { date: '2026-06-28', description: 'Gaji Juni 2026', amount: 12500000, direction: 'INCOME', status: 'SETTLED', purpose: 'OPERATIONAL', category: 'Gaji', account: 'Mandiri Gaji', counterparty: 'PT Employer', note: null },
  { date: '2026-06-27', description: 'Makan siang tim', amount: 185000, direction: 'EXPENSE', status: 'SETTLED', purpose: 'REIMBURSABLE', category: 'Makan & Minum', account: 'BCA Utama', counterparty: null, note: 'Reimbursable ke kantor' },
  { date: '2026-06-26', description: 'Grab ke kantor', amount: 32000, direction: 'EXPENSE', status: 'SETTLED', purpose: 'PERSONAL', category: 'Transportasi', account: 'Dana', counterparty: 'Grab', note: null },
  { date: '2026-06-25', description: 'Transfer ke Dana', amount: 2000000, direction: 'TRANSFER', status: 'SETTLED', purpose: 'TRANSFER', category: 'Transfer Internal', account: 'BCA Utama', counterparty: 'Dana', note: null },
  { date: '2026-06-24', description: 'Listrik bulan Juni', amount: 450000, direction: 'EXPENSE', status: 'SETTLED', purpose: 'OPERATIONAL', category: 'Tagihan', account: 'BCA Utama', counterparty: 'PLN', note: null },
  { date: '2026-06-23', description: 'Freelance project A', amount: 3500000, direction: 'INCOME', status: 'PENDING', purpose: 'OPERATIONAL', category: 'Freelance', account: 'BCA Utama', counterparty: 'Client X', note: null },
  { date: '2026-06-22', description: 'Belanja Indomaret', amount: 120000, direction: 'EXPENSE', status: 'SETTLED', purpose: 'PERSONAL', category: 'Belanja', account: 'Dana', counterparty: 'Indomaret', note: null },
  { date: '2026-06-21', description: 'Makan malam keluarga', amount: 320000, direction: 'EXPENSE', status: 'SETTLED', purpose: 'PERSONAL', category: 'Makan & Minum', account: 'BCA Utama', counterparty: null, note: null },
  { date: '2026-06-20', description: 'Internet Indihome', amount: 275000, direction: 'EXPENSE', status: 'SETTLED', purpose: 'OPERATIONAL', category: 'Tagihan', account: 'BCA Utama', counterparty: 'Telkom', note: null },
  { date: '2026-06-19', description: 'Kopi & snack', amount: 55000, direction: 'EXPENSE', status: 'SETTLED', purpose: 'PERSONAL', category: 'Makan & Minum', account: 'Dana', counterparty: null, note: null },
  { date: '2026-06-18', description: 'Bensin motor', amount: 80000, direction: 'EXPENSE', status: 'SETTLED', purpose: 'PERSONAL', category: 'Transportasi', account: 'BCA Utama', counterparty: null, note: null },
  { date: '2026-06-17', description: 'Transfer ke Mandiri', amount: 5000000, direction: 'TRANSFER', status: 'SETTLED', purpose: 'TRANSFER', category: 'Transfer Internal', account: 'BCA Utama', counterparty: 'Mandiri Gaji', note: null },
  { date: '2026-06-16', description: 'Klaim reimbursement', amount: 185000, direction: 'INCOME', status: 'SETTLED', purpose: 'REIMBURSABLE', category: 'Makan & Minum', account: 'Mandiri Gaji', counterparty: 'PT Employer', note: 'Klaim untuk tanggal 2026-06-27' },
  { date: '2026-06-15', description: 'Langganan Spotify', amount: 54990, direction: 'EXPENSE', status: 'SETTLED', purpose: 'PERSONAL', category: 'Belanja', account: 'Dana', counterparty: 'Spotify', note: null },
  { date: '2026-06-14', description: 'Makan siang sendiri', amount: 35000, direction: 'EXPENSE', status: 'CANCELLED', purpose: 'PERSONAL', category: 'Makan & Minum', account: 'Dana', counterparty: null, note: 'Dibatalkan, refund sudah masuk' },
]

export const FIXTURE_TRANSACTIONS: FixtureTransaction[] = raw.map((t, i) => ({ id: i + 1, ...t }))

export type TransactionFilters = {
  search: string
  account: string
  direction: string
  status: string
  purpose: string
}

export type SortField = 'date' | 'amount' | 'description'
export type SortDir = 'asc' | 'desc'

export interface TransactionPage {
  items: FixtureTransaction[]
  total: number
  page: number
  pageSize: number
}

export function queryTransactions(
  filters: TransactionFilters,
  sort: { field: SortField; dir: SortDir },
  page: number,
  pageSize: number,
): TransactionPage {
  let items = [...FIXTURE_TRANSACTIONS]

  if (filters.search) {
    const q = filters.search.toLowerCase()
    items = items.filter(
      (t) =>
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.account.toLowerCase().includes(q) ||
        (t.counterparty?.toLowerCase().includes(q) ?? false),
    )
  }
  if (filters.account) items = items.filter((t) => t.account === filters.account)
  if (filters.direction) items = items.filter((t) => t.direction === filters.direction)
  if (filters.status) items = items.filter((t) => t.status === filters.status)
  if (filters.purpose) items = items.filter((t) => t.purpose === filters.purpose)

  items.sort((a, b) => {
    let cmp = 0
    if (sort.field === 'date') cmp = a.date.localeCompare(b.date)
    else if (sort.field === 'amount') cmp = a.amount - b.amount
    else cmp = a.description.localeCompare(b.description)
    return sort.dir === 'asc' ? cmp : -cmp
  })

  const total = items.length
  const start = (page - 1) * pageSize
  return { items: items.slice(start, start + pageSize), total, page, pageSize }
}

export const FIXTURE_ACCOUNTS = ACCOUNTS
export const FIXTURE_CATEGORIES = CATEGORIES
