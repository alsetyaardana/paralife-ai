import React, { useState } from 'react'
import { Drawer } from '../../../components/Drawer/Drawer'
import { Input } from '../../../components/Input/Input'
import { Select } from '../../../components/Select/Select'
import { Button } from '../../../components/Button/Button'
import { useApiData } from '../../../hooks/useApiData'
import { financeAccounts, financeTransactions } from '../../../api/finance'
import type { Transaction } from '../../../api/finance'
import { formatIDR, mapApiError } from '../financeUtils'
import styles from './SettleReimbursementDrawer.module.css'

interface Props {
  target: Transaction | null
  onClose: () => void
  onSuccess: () => void
}

export function SettleReimbursementDrawer({ target, onClose, onSuccess }: Props) {
  const [accountId, setAccountId] = useState('')
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10))
  const [receiptDesc, setReceiptDesc] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [accountsState] = useApiData((sig) => financeAccounts.list(sig), [])
  const accounts = accountsState.status === 'ok' ? accountsState.data : []

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!target) return
    if (!accountId) { setError('Pilih akun penerimaan'); return }
    setSubmitting(true)
    setError('')
    try {
      await financeTransactions.create({
        account_id: Number(accountId),
        direction: 'income',
        purpose: 'reimbursable',
        amount: target.amount,
        transaction_date: receiptDate,
        description: receiptDesc || `Reimbursement: ${target.description}`,
        status: 'settled',
        linked_transaction_id: target.id,
      })
      onSuccess()
      setAccountId('')
      setReceiptDesc('')
    } catch (err) {
      setError(mapApiError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Drawer
      open={!!target}
      title="Settle Reimbursement"
      onClose={onClose}
      width="440px"
    >
      {target && (
        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.summary}>
            <p className={styles.summaryLabel}>Transaksi asli</p>
            <p className={styles.summaryDesc}>{target.description || '—'}</p>
            <p className={styles.summaryAmount}>{formatIDR(target.amount)}</p>
          </div>

          <Select
            label="Akun Penerimaan"
            options={[
              { value: '', label: 'Pilih akun…' },
              ...accounts.map(a => ({ value: String(a.id), label: a.name })),
            ]}
            value={accountId}
            onChange={e => setAccountId(e.target.value)}
          />

          <Input
            id="settle-date"
            label="Tanggal Terima"
            type="date"
            value={receiptDate}
            onChange={e => setReceiptDate(e.target.value)}
            required
          />

          <Input
            id="settle-desc"
            label="Keterangan (opsional)"
            value={receiptDesc}
            onChange={e => setReceiptDesc(e.target.value)}
            placeholder={`Reimbursement: ${target.description}`}
          />

          {error && <p className={styles.error}>{error}</p>}

          <div className={styles.actions}>
            <Button type="button" variant="secondary" size="sm" onClick={onClose} disabled={submitting}>
              Batal
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting || !accountId}>
              {submitting ? 'Menyimpan…' : 'Konfirmasi Settle'}
            </Button>
          </div>
        </form>
      )}
    </Drawer>
  )
}
