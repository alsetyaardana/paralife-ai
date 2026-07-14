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

type FormMode = 'expense' | 'income' | 'transfer'

interface FormState {
  mode: FormMode
  account_id: number
  transfer_to_account_id: number
  direction: 'income' | 'expense'
  purpose: 'personal' | 'reimbursable' | 'transfer'
  amount: number
  transaction_date: string
  description: string
  status: 'settled' | 'pending' | 'cancelled'
  category_id: number | null
}

export function TransactionForm({ accounts, categories, initial, onSuccess, onCancel }: Props) {
  const isEdit = !!initial

  const [form, setForm] = useState<FormState>(() => {
    if (initial) {
      const mode: FormMode = initial.purpose === 'transfer' ? 'transfer'
        : initial.direction === 'income' ? 'income' : 'expense'
      return {
        mode,
        account_id: initial.account_id,
        transfer_to_account_id: accounts[1]?.id ?? 0,
        direction: initial.direction,
        purpose: initial.purpose === 'transfer' ? 'transfer' : initial.purpose,
        amount: initial.amount,
        transaction_date: initial.transaction_date.slice(0, 10),
        description: initial.description,
        status: initial.status === 'reimbursed' ? 'settled' : initial.status,
        category_id: initial.category_id,
      }
    }
    return {
      mode: 'expense',
      account_id: accounts[0]?.id ?? 0,
      transfer_to_account_id: accounts[1]?.id ?? 0,
      direction: 'expense',
      purpose: 'personal',
      amount: 0,
      transaction_date: new Date().toISOString().slice(0, 10),
      description: '',
      status: 'settled',
      category_id: null,
    }
  })

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  function setMode(mode: FormMode) {
    setForm(prev => ({
      ...prev,
      mode,
      direction: mode === 'income' ? 'income' : 'expense',
      purpose: mode === 'transfer' ? 'transfer' : mode === 'income' ? 'personal' : prev.purpose === 'transfer' ? 'personal' : prev.purpose,
      category_id: null,
    }))
  }

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(prev => ({ ...prev, [k]: v }))
  }

  const relevantCats = form.mode !== 'transfer'
    ? categories.filter(c => c.direction === form.direction || c.direction === 'both')
    : []

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.account_id) { setError('Pilih akun'); return }
    if (!form.amount || form.amount <= 0) { setError('Jumlah harus lebih dari 0'); return }
    if (form.mode === 'transfer') {
      if (!form.transfer_to_account_id) { setError('Pilih akun tujuan'); return }
      if (form.account_id === form.transfer_to_account_id) { setError('Akun asal dan tujuan tidak boleh sama'); return }
    }

    setSubmitting(true)
    setError('')
    try {
      if (isEdit) {
        await financeTransactions.update(initial!.id, {
          amount: form.amount,
          transaction_date: form.transaction_date,
          description: form.description,
          status: form.status,
          category_id: form.category_id,
        })
      } else {
        const payload: TransactionCreate = {
          account_id: form.account_id,
          direction: form.mode === 'transfer' ? 'expense' : form.direction,
          purpose: form.purpose,
          amount: form.amount,
          transaction_date: form.transaction_date,
          description: form.description,
          status: form.status,
          category_id: form.category_id,
        }
        if (form.mode === 'transfer') {
          payload.transfer_to_account_id = form.transfer_to_account_id
        }
        await financeTransactions.create(payload)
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

      {/* Mode selector */}
      {!isEdit && (
        <div className={styles.modeBar}>
          {(['expense', 'income', 'transfer'] as FormMode[]).map(m => (
            <button
              key={m}
              type="button"
              className={[styles.modeBtn, form.mode === m ? styles.modeBtnActive : ''].join(' ')}
              onClick={() => setMode(m)}
            >
              {m === 'expense' ? 'Pengeluaran' : m === 'income' ? 'Pemasukan' : 'Transfer'}
            </button>
          ))}
        </div>
      )}

      {/* Account fields */}
      {form.mode === 'transfer' ? (
        <div className={styles.row}>
          <Select
            label="Akun Asal"
            options={accounts.map(a => ({ value: String(a.id), label: a.name }))}
            value={String(form.account_id)}
            onChange={e => set('account_id', Number(e.target.value))}
          />
          <Select
            label="Akun Tujuan"
            options={accounts.map(a => ({ value: String(a.id), label: a.name }))}
            value={String(form.transfer_to_account_id)}
            onChange={e => set('transfer_to_account_id', Number(e.target.value))}
          />
        </div>
      ) : (
        <Select
          label="Akun"
          options={accounts.map(a => ({ value: String(a.id), label: a.name }))}
          value={String(form.account_id)}
          onChange={e => set('account_id', Number(e.target.value))}
          disabled={isEdit}
        />
      )}

      {/* Purpose — only for expense/income */}
      {form.mode !== 'transfer' && !isEdit && (
        <Select
          label="Purpose"
          options={[
            { value: 'personal', label: 'Pribadi' },
            { value: 'reimbursable', label: 'Reimbursable' },
          ]}
          value={form.purpose}
          onChange={e => set('purpose', e.target.value as 'personal' | 'reimbursable')}
        />
      )}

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
          label="Kategori"
          options={[
            { value: '', label: 'Tanpa kategori' },
            ...relevantCats.map(c => ({ value: String(c.id), label: c.name })),
          ]}
          value={form.category_id ? String(form.category_id) : ''}
          onChange={e => set('category_id', e.target.value ? Number(e.target.value) : null)}
        />
      )}

      {form.mode !== 'transfer' && (
        <Select
          label="Status"
          options={[
            { value: 'settled', label: 'Settled' },
            { value: 'pending', label: 'Pending' },
            { value: 'cancelled', label: 'Cancelled' },
          ]}
          value={form.status}
          onChange={e => set('status', e.target.value as 'settled' | 'pending' | 'cancelled')}
        />
      )}

      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.actions}>
        <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={submitting}>
          Batal
        </Button>
        <Button type="submit" variant="primary" size="sm" disabled={submitting}>
          {submitting
            ? 'Menyimpan…'
            : isEdit ? 'Simpan Perubahan'
            : form.mode === 'transfer' ? 'Transfer'
            : 'Tambah'}
        </Button>
      </div>
    </form>
  )
}
