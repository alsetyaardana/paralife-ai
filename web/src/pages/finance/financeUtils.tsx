import { Badge } from '../../components/Badge/Badge'
import type { Direction, TxStatus, Purpose, LinkedTransactionSummary } from '../../api/finance'

export function formatIDR(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount)
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
  })
}

export function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function mapApiError(err: unknown): string {
  if (err instanceof Error) return err.message
  return 'Terjadi kesalahan'
}

export function TransferBadge({ dir }: { dir: Direction }) {
  return <Badge color="info">{dir === 'income' ? 'Transfer Masuk' : 'Transfer Keluar'}</Badge>
}

export function DirectionBadge({ dir, purpose }: { dir: Direction; purpose?: Purpose }) {
  if (purpose === 'transfer') return <TransferBadge dir={dir} />
  if (dir === 'income') return <Badge color="success">Pemasukan</Badge>
  return <Badge color="danger">Pengeluaran</Badge>
}

export function TransferAccountRoute({
  accountName, linkedTransaction, direction,
}: {
  accountName: string
  linkedTransaction: LinkedTransactionSummary | null
  direction: Direction
}) {
  if (!linkedTransaction) return <span>{accountName}</span>
  const from = direction === 'expense' ? accountName : linkedTransaction.account_name
  const to   = direction === 'expense' ? linkedTransaction.account_name : accountName
  return <span>{from} → {to}</span>
}

export function StatusBadge({ status }: { status: TxStatus }) {
  const map: Record<TxStatus, { color: 'success' | 'warning' | 'default' | 'info'; label: string }> = {
    settled:    { color: 'success', label: 'Settled' },
    pending:    { color: 'warning', label: 'Pending' },
    cancelled:  { color: 'default', label: 'Cancelled' },
    reimbursed: { color: 'info',    label: 'Reimbursed' },
  }
  const { color, label } = map[status] ?? { color: 'default', label: status }
  return <Badge color={color}>{label}</Badge>
}

export function PurposeBadge({ purpose }: { purpose: Purpose }) {
  const map: Record<Purpose, { color: 'default' | 'info' | 'warning'; label: string }> = {
    personal:    { color: 'default', label: 'Pribadi' },
    reimbursable:{ color: 'warning', label: 'Reimbursable' },
    transfer:    { color: 'info',    label: 'Transfer' },
  }
  const { color, label } = map[purpose] ?? { color: 'default', label: purpose }
  return <Badge color={color}>{label}</Badge>
}

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  cash: 'Tunai',
  bank: 'Bank',
  'e-wallet': 'E-Wallet',
  credit: 'Kredit',
  investment: 'Investasi',
  other: 'Lainnya',
}

export const DIRECTION_OPTIONS = [
  { value: '', label: 'Semua jenis' },
  { value: 'income',  label: 'Pemasukan' },
  { value: 'expense', label: 'Pengeluaran' },
]

export const STATUS_OPTIONS = [
  { value: '', label: 'Semua status' },
  { value: 'settled',    label: 'Settled' },
  { value: 'pending',    label: 'Pending' },
  { value: 'cancelled',  label: 'Cancelled' },
  { value: 'reimbursed', label: 'Reimbursed' },
]

export const PURPOSE_OPTIONS = [
  { value: '', label: 'Semua purpose' },
  { value: 'personal',     label: 'Pribadi' },
  { value: 'reimbursable', label: 'Reimbursable' },
  { value: 'transfer',     label: 'Transfer' },
]
