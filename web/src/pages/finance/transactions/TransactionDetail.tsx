import React, { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Edit2, Trash2 } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { financeAccounts, financeCategories, financeTransactions } from '../../../api/finance'
import { Button } from '../../../components/Button/Button'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { Drawer } from '../../../components/Drawer/Drawer'
import { useToast } from '../../../components/Toast/Toast'
import { TransactionForm } from './TransactionForm'
import {
  formatIDR, formatDate, DirectionBadge, StatusBadge, PurposeBadge, TransferBadge,
} from '../financeUtils'
import styles from './TransactionDetail.module.css'

export function TransactionDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [editOpen, setEditOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [rev, setRev] = useState(0)

  const [txState, reload] = useApiData(
    (sig) => financeTransactions.get(Number(id), sig),
    [id, rev],
  )
  const [accountsState] = useApiData((sig) => financeAccounts.list(sig), [])
  const [catsState] = useApiData((sig) => financeCategories.list(undefined, sig), [])

  const accounts = accountsState.status === 'ok' ? accountsState.data : []
  const categories = catsState.status === 'ok' ? catsState.data : []

  async function handleDelete() {
    if (!window.confirm('Hapus transaksi ini? Tindakan tidak dapat dibatalkan.')) return
    setDeleting(true)
    try {
      await financeTransactions.delete(Number(id))
      showToast('Transaksi berhasil dihapus', 'success')
      navigate('/app/finance/transactions')
    } catch {
      showToast('Gagal menghapus transaksi', 'error')
      setDeleting(false)
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.topBar}>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/finance/transactions')}>
          <ArrowLeft size={14} /> Kembali
        </Button>
        {txState.status === 'ok' && (
          <div className={styles.actions}>
            <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
              <Edit2 size={14} /> Edit
            </Button>
            <Button variant="danger" size="sm" onClick={handleDelete} disabled={deleting}>
              <Trash2 size={14} /> Hapus
            </Button>
          </div>
        )}
      </div>

      {txState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {txState.status === 'error' && <ErrorState message={txState.message} onRetry={reload} />}

      {txState.status === 'ok' && (() => {
        const tx = txState.data
        return (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div>
                <h2 className={styles.desc}>{tx.description || '—'}</h2>
                <p className={styles.date}>{formatDate(tx.transaction_date)}</p>
              </div>
              <div className={styles.amountBlock}>
                <span className={[
                  styles.amount,
                  tx.direction === 'income' ? styles.income : styles.expense,
                ].join(' ')}>
                  {tx.direction === 'income' ? '+' : '-'}{formatIDR(tx.amount)}
                </span>
              </div>
            </div>

            <div className={styles.fields}>
              {tx.purpose === 'transfer' ? (
                <>
                  <Field label="Jenis"><TransferBadge dir={tx.direction} /></Field>
                  <Field label="Akun Asal">
                    {tx.direction === 'expense' ? tx.account_name : (tx.linked_transaction?.account_name ?? '—')}
                  </Field>
                  <Field label="Akun Tujuan">
                    {tx.direction === 'expense' ? (tx.linked_transaction?.account_name ?? '—') : tx.account_name}
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Akun">{tx.account_name}</Field>
                  <Field label="Jenis"><DirectionBadge dir={tx.direction} /></Field>
                </>
              )}
              <Field label="Purpose"><PurposeBadge purpose={tx.purpose} /></Field>
              <Field label="Status"><StatusBadge status={tx.status} /></Field>
              {tx.category_name && <Field label="Kategori">{tx.category_name}</Field>}
              {tx.external_id && <Field label="External ID">{tx.external_id}</Field>}
              {tx.linked_transaction_id && (
                <Field label="Transaksi Terkait">
                  <button
                    className={styles.link}
                    onClick={() => navigate(`/app/finance/transactions/${tx.linked_transaction_id}`)}
                  >
                    #{tx.linked_transaction_id}
                    {tx.linked_transaction && ` (${tx.linked_transaction.account_name})`}
                  </button>
                </Field>
              )}
            </div>
          </div>
        )
      })()}

      {txState.status === 'ok' && (
        <Drawer open={editOpen} title="Edit Transaksi" onClose={() => setEditOpen(false)} width="480px">
          <TransactionForm
            accounts={accounts}
            categories={categories}
            initial={txState.data}
            onSuccess={() => {
              setEditOpen(false)
              setRev(r => r + 1)
              showToast('Perubahan tersimpan', 'success')
            }}
            onCancel={() => setEditOpen(false)}
          />
        </Drawer>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{children}</dd>
    </div>
  )
}
