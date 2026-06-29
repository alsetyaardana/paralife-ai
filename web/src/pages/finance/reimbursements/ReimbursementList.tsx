import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApiData } from '../../../hooks/useApiData'
import { financeTransactions } from '../../../api/finance'
import type { Transaction } from '../../../api/finance'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { useToast } from '../../../components/Toast/Toast'
import { formatIDR, formatDate, StatusBadge } from '../financeUtils'
import { SettleReimbursementDrawer } from './SettleReimbursementDrawer'
import styles from './ReimbursementList.module.css'

export function ReimbursementList() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [settleTarget, setSettleTarget] = useState<Transaction | null>(null)
  const [rev, setRev] = useState(0)

  const [pendingState, reloadPending] = useApiData(
    (sig) => financeTransactions.list(
      { direction: 'expense', purpose: 'reimbursable', status: 'pending', page: 1, page_size: 50 },
      sig,
    ),
    [rev],
  )

  const [reimbursedState] = useApiData(
    (sig) => financeTransactions.list(
      { direction: 'expense', purpose: 'reimbursable', status: 'reimbursed', page: 1, page_size: 50 },
      sig,
    ),
    [rev],
  )

  const pending = pendingState.status === 'ok' ? pendingState.data.items : []
  const reimbursed = reimbursedState.status === 'ok' ? reimbursedState.data.items : []

  const cols = [
    {
      key: 'date',
      header: 'Tanggal',
      width: '120px',
      render: (r: Transaction) => <span className={styles.dateCell}>{formatDate(r.transaction_date)}</span>,
    },
    {
      key: 'desc',
      header: 'Deskripsi',
      render: (r: Transaction) => <span>{r.description || '—'}</span>,
    },
    {
      key: 'account',
      header: 'Akun',
      width: '150px',
      render: (r: Transaction) => <span>{r.account_name}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
      render: (r: Transaction) => <StatusBadge status={r.status} />,
    },
    {
      key: 'amount',
      header: 'Jumlah',
      width: '140px',
      align: 'right' as const,
      render: (r: Transaction) => <span className={styles.amount}>{formatIDR(r.amount)}</span>,
    },
    {
      key: 'action',
      header: '',
      width: '110px',
      render: (r: Transaction) => r.status === 'pending' ? (
        <Button variant="primary" size="sm" onClick={(e) => { e.stopPropagation(); setSettleTarget(r) }}>
          Settle
        </Button>
      ) : null,
    },
  ]

  const totalOutstanding = pending.reduce((s, r) => s + r.amount, 0)

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Reimbursements</h2>
          {pending.length > 0 && (
            <p className={styles.outstanding}>
              Outstanding: <strong>{formatIDR(totalOutstanding)}</strong> ({pending.length} transaksi)
            </p>
          )}
        </div>
      </div>

      {(pendingState.status === 'error' || reimbursedState.status === 'error') && (
        <ErrorState
          message={(pendingState.status === 'error' ? pendingState.message : reimbursedState.status === 'error' ? reimbursedState.message : '')}
          onRetry={reloadPending}
        />
      )}

      <section>
        <h3 className={styles.sectionLabel}>Pending ({pending.length})</h3>
        {pendingState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
        {pendingState.status === 'ok' && (
          <Table
            columns={cols}
            rows={pending}
            rowKey={r => r.id}
            onRowClick={r => navigate(`/app/finance/transactions/${r.id}`)}
            emptyState={
              <EmptyState
                title="Tidak ada reimbursement outstanding"
                description="Semua pengeluaran reimbursable sudah diselesaikan."
              />
            }
          />
        )}
      </section>

      <section>
        <h3 className={styles.sectionLabel}>Sudah Direimburse ({reimbursed.length})</h3>
        {reimbursedState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
        {reimbursedState.status === 'ok' && (
          <Table
            columns={cols}
            rows={reimbursed}
            rowKey={r => r.id}
            onRowClick={r => navigate(`/app/finance/transactions/${r.id}`)}
            emptyState={
              <EmptyState
                title="Belum ada reimbursement yang diselesaikan"
                description=""
              />
            }
          />
        )}
      </section>

      <SettleReimbursementDrawer
        target={settleTarget}
        onClose={() => setSettleTarget(null)}
        onSuccess={() => {
          setSettleTarget(null)
          setRev(r => r + 1)
          showToast('Reimbursement berhasil diselesaikan', 'success')
        }}
      />
    </div>
  )
}
