import React, { useState } from 'react'
import { Input } from '../../../components/Input/Input'
import { Select } from '../../../components/Select/Select'
import { Button } from '../../../components/Button/Button'
import { financeTransactions } from '../../../api/finance'
import type { Account, FinanceCategory, Transaction, TransactionCreate } from '../../../api/finance'
import { mapApiError } from '../financeUtils'
import styles from './TransactionForm.module.css'

interface Props {
  accounts: Account[]
  categories: FinanceCategory[]
  initial?: Transaction
  onSuccess: () => void
  onCancel: () => void
}

const EMPTY: TransactionCreate = {
  account_id: 0,
  direction: 'expense',
  purpose: 'personal',
  amount: 0,
  transaction_date: new Date().toISOString().slice(0, 10),
  description: '',
  status: 'settled',
}

export function TransactionForm({ accounts, categories, initial, onSuccess, onCancel }: Props) {
  const [form, setForm] = useState<TransactionCreate>(() => initial
    ? {
        account_id: initial.account_id,
        direction: initial.direction,
        purpose: initial.purpose,
        amount: initial.amount,
        transaction_date: initial.transaction_date.slice(0, 10),
        description: initial.description,
        status: initial.status,
        category_id: initial.category_id ?? undefined,
      }
    : { ...EMPTY, account_id: accounts[0]?.id ?? 0 }
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const set = <K extends keyof TransactionCreate>(k: K, v: TransactionCreate[K]) =>
    setForm(prev => ({ ...prev, [k]: v }))

  const relevantCats = categories.filter(c =>
    c.direction === form.direction || c.direction === 'both'
  )

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.account_id) { setError('Pilih akun'); return }
    if (!form.amount || form.amount <= 0) { setError('Jumlah harus lebih dari 0'); return }
    setSubmitting(true)
    setError('')
    try {
      if (initial) {
        await financeTransactions.update(initial.id, {
          amount: form.amount,
          transaction_date: form.transaction_date,
          description: form.description,
          status: form.status,
          category_id: form.category_id,
        })
      } else {
        await financeTransactions.create(form)
      }
      onSuccess()
    } catch (err) {
      setError(mapApiError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <Select
        options={accounts.map(a => ({ value: String(a.id), label: a.name }))}
        value={String(form.account_id)}
        onChange={e => set('account_id', Number(e.target.value))}
        label="Akun"
        disabled={!!initial}
      />

      <div className={styles.row}>
        <Select
          options={[
            { value: 'expense', label: 'Pengeluaran' },
            { value: 'income', label: 'Pemasukan' },
          ]}
          value={form.direction}
          onChange={e => set('direction', e.target.value as 'income' | 'expense')}
          label="Jenis"
          disabled={!!initial}
        />
        <Select
          options={[
            { value: 'personal', label: 'Pribadi' },
            { value: 'reimbursable', label: 'Reimbursable' },
          ]}
          value={form.purpose}
          onChange={e => set('purpose', e.target.value as 'personal' | 'reimbursable')}
          label="Purpose"
          disabled={!!initial}
        />
      </div>

      <Input
        id="tx-amount"
        label="Jumlah (IDR)"
        type="number"
        min={0}
        step={1}
        value={form.amount || ''}
        onChange={e => set('amount', Number(e.target.value))}
        required
      />

      <Input
        id="tx-date"
        label="Tanggal"
        type="date"
        value={form.transaction_date}
        onChange={e => set('transaction_date', e.target.value)}
        required
      />

      <Input
        id="tx-desc"
        label="Deskripsi"
        value={form.description ?? ''}
        onChange={e => set('description', e.target.value)}
        placeholder="Nama transaksi…"
      />

      {relevantCats.length > 0 && (
        <Select
          options={[
            { value: '', label: 'Tanpa kategori' },
            ...relevantCats.map(c => ({ value: String(c.id), label: c.name })),
          ]}
          value={form.category_id ? String(form.category_id) : ''}
          onChange={e => set('category_id', e.target.value ? Number(e.target.value) : undefined)}
          label="Kategori"
        />
      )}

      <Select
        options={[
          { value: 'settled', label: 'Settled' },
          { value: 'pending', label: 'Pending' },
          { value: 'cancelled', label: 'Cancelled' },
        ]}
        value={form.status}
        onChange={e => set('status', e.target.value as 'settled' | 'pending' | 'cancelled')}
        label="Status"
      />

      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.actions}>
        <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={submitting}>
          Batal
        </Button>
        <Button type="submit" variant="primary" size="sm" disabled={submitting}>
          {submitting ? 'Menyimpan…' : initial ? 'Simpan Perubahan' : 'Tambah'}
        </Button>
      </div>
    </form>
  )
}
