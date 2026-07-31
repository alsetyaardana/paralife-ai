import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { financeBudgets } from '../../../api/finance'
import type { BudgetStatus } from '../../../api/finance'
import { Button } from '../../../components/Button/Button'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { Drawer } from '../../../components/Drawer/Drawer'
import { Badge } from '../../../components/Badge/Badge'
import { useToast } from '../../../components/Toast/Toast'
import { formatIDR } from '../financeUtils'
import { BudgetForm } from './BudgetForm'
import styles from './BudgetList.module.css'

export function BudgetList() {
  const { showToast } = useToast()
  const [addOpen, setAddOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<BudgetStatus | null>(null)
  const [rev, setRev] = useState(0)

  const [statusState, reload] = useApiData((sig) => financeBudgets.status(undefined, sig), [rev])
  const statuses = statusState.status === 'ok' ? statusState.data : []

  async function handleDelete(b: BudgetStatus) {
    const label = b.category_name ?? 'Overall'
    if (!window.confirm(`Hapus budget "${label}"? Tindakan tidak dapat dibatalkan.`)) return
    try {
      await financeBudgets.delete(b.budget_id)
      setRev(r => r + 1)
      showToast('Budget dihapus', 'success')
    } catch {
      showToast('Gagal menghapus budget', 'error')
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Budget</h2>
          {statusState.status === 'ok' && <p className={styles.subtitle}>{statuses.length} budget · {statuses[0]?.month}</p>}
        </div>
        <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
          <Plus size={14} /> Tambah Budget
        </Button>
      </div>

      {statusState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {statusState.status === 'error' && <ErrorState message={statusState.message} onRetry={reload} />}

      {statusState.status === 'ok' && statuses.length === 0 && (
        <EmptyState
          title="Belum ada budget"
          description="Tambah budget bulanan per kategori atau overall untuk memantau sisa pengeluaran harian."
          action={<Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>+ Tambah Budget</Button>}
        />
      )}

      {statuses.length > 0 && (
        <div className={styles.grid}>
          {statuses.map(b => (
            <BudgetCard
              key={b.budget_id}
              status={b}
              onEdit={() => setEditTarget(b)}
              onDelete={() => handleDelete(b)}
            />
          ))}
        </div>
      )}

      <Drawer open={addOpen} title="Tambah Budget" onClose={() => setAddOpen(false)} width="400px">
        <BudgetForm
          onSuccess={() => {
            setAddOpen(false)
            setRev(r => r + 1)
            showToast('Budget ditambahkan', 'success')
          }}
          onCancel={() => setAddOpen(false)}
        />
      </Drawer>

      <Drawer open={!!editTarget} title="Edit Budget" onClose={() => setEditTarget(null)} width="400px">
        {editTarget && (
          <BudgetForm
            initial={{
              id: editTarget.budget_id,
              category_id: editTarget.category_id,
              category_name: editTarget.category_name,
              monthly_amount: editTarget.monthly_amount,
              created_at: '',
              updated_at: '',
            }}
            onSuccess={() => {
              setEditTarget(null)
              setRev(r => r + 1)
              showToast('Budget diperbarui', 'success')
            }}
            onCancel={() => setEditTarget(null)}
          />
        )}
      </Drawer>
    </div>
  )
}

function BudgetCard({
  status, onEdit, onDelete,
}: { status: BudgetStatus; onEdit: () => void; onDelete: () => void }) {
  const pct = status.monthly_amount > 0
    ? Math.min(100, Math.round((status.spent / status.monthly_amount) * 100))
    : 0

  return (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <span className={styles.cardName}>{status.category_name ?? 'Overall'}</span>
        {status.is_over_budget && <Badge color="danger">Over budget</Badge>}
      </div>

      <div className={styles.progressTrack}>
        <div
          className={[styles.progressFill, status.is_over_budget ? styles.progressFillOver : ''].join(' ')}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className={styles.figures}>
        <div>
          <span className={styles.figureLabel}>Terpakai</span>
          <span className={styles.figureValue}>{formatIDR(status.spent)}</span>
        </div>
        <div>
          <span className={styles.figureLabel}>Budget bulanan</span>
          <span className={styles.figureValue}>{formatIDR(status.monthly_amount)}</span>
        </div>
      </div>

      {status.daily_remaining_allowance !== null && (
        <div className={styles.dailyRow}>
          <span className={styles.dailyLabel}>Sisa per hari ({status.days_remaining_in_month} hari lagi)</span>
          <span className={styles.dailyValue}>{formatIDR(status.daily_remaining_allowance)}</span>
        </div>
      )}

      <div className={styles.cardActions}>
        <Button variant="ghost" size="sm" onClick={onEdit}>Edit</Button>
        <Button variant="ghost" size="sm" onClick={onDelete}>Hapus</Button>
      </div>
    </div>
  )
}
