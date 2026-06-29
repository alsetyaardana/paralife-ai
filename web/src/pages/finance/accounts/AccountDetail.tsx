import React, { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Edit2, Archive } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { financeAccounts } from '../../../api/finance'
import { Button } from '../../../components/Button/Button'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { Drawer } from '../../../components/Drawer/Drawer'
import { useToast } from '../../../components/Toast/Toast'
import { AccountForm } from './AccountForm'
import { formatIDR, ACCOUNT_TYPE_LABELS } from '../financeUtils'
import styles from './AccountDetail.module.css'

export function AccountDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [editOpen, setEditOpen] = useState(false)
  const [rev, setRev] = useState(0)

  const [accState, reload] = useApiData(
    (sig) => financeAccounts.get(Number(id), sig),
    [id, rev],
  )

  async function handleArchive() {
    if (accState.status !== 'ok') return
    const acc = accState.data
    const action = acc.is_active ? 'mengarsipkan' : 'mengaktifkan kembali'
    if (!window.confirm(`Yakin ingin ${action} akun ini?`)) return
    try {
      await financeAccounts.archive(acc.id)
      setRev(r => r + 1)
      showToast(`Akun berhasil ${acc.is_active ? 'diarsipkan' : 'diaktifkan'}`, 'success')
    } catch {
      showToast('Gagal mengubah status akun', 'error')
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.topBar}>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/finance/accounts')}>
          <ArrowLeft size={14} /> Kembali
        </Button>
        {accState.status === 'ok' && (
          <div className={styles.actions}>
            <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
              <Edit2 size={14} /> Edit
            </Button>
            <Button variant="secondary" size="sm" onClick={handleArchive}>
              <Archive size={14} /> {accState.data.is_active ? 'Arsipkan' : 'Aktifkan'}
            </Button>
          </div>
        )}
      </div>

      {accState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {accState.status === 'error' && <ErrorState message={accState.message} onRetry={reload} />}

      {accState.status === 'ok' && (() => {
        const acc = accState.data
        return (
          <div className={styles.card}>
            <div
              className={styles.cardTop}
              style={{ borderLeftColor: acc.color || 'var(--color-primary)' }}
            >
              <div>
                <h2 className={styles.name}>{acc.name}</h2>
                <p className={styles.type}>{ACCOUNT_TYPE_LABELS[acc.account_type] ?? acc.account_type}</p>
              </div>
              <div>
                <p className={styles.balanceLabel}>Saldo</p>
                <p className={styles.balance}>{formatIDR(acc.balance)}</p>
              </div>
            </div>
            <div className={styles.fields}>
              <Field label="Mata Uang">{acc.currency}</Field>
              <Field label="Saldo Awal">{formatIDR(acc.initial_balance)}</Field>
              <Field label="Status">{acc.is_active ? 'Aktif' : 'Diarsipkan'}</Field>
            </div>
          </div>
        )
      })()}

      {accState.status === 'ok' && (
        <Drawer open={editOpen} title="Edit Akun" onClose={() => setEditOpen(false)} width="440px">
          <AccountForm
            initial={accState.data}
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
    <div className={styles.field}>
      <dt className={styles.fieldLabel}>{label}</dt>
      <dd className={styles.fieldValue}>{children}</dd>
    </div>
  )
}
