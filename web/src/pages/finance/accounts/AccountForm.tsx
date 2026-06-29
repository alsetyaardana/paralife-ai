import React, { useState } from 'react'
import { Input } from '../../../components/Input/Input'
import { Select } from '../../../components/Select/Select'
import { Button } from '../../../components/Button/Button'
import { financeAccounts } from '../../../api/finance'
import type { Account, AccountCreate } from '../../../api/finance'
import { ACCOUNT_TYPE_LABELS, mapApiError } from '../financeUtils'
import styles from './AccountForm.module.css'

interface Props {
  initial?: Account
  onSuccess: () => void
  onCancel: () => void
}

const EMPTY: AccountCreate = {
  name: '',
  account_type: 'bank',
  currency: 'IDR',
  initial_balance: 0,
  color: '#5a9aab',
}

export function AccountForm({ initial, onSuccess, onCancel }: Props) {
  const [form, setForm] = useState<AccountCreate>(() => initial
    ? {
        name: initial.name,
        account_type: initial.account_type,
        currency: initial.currency,
        initial_balance: initial.initial_balance,
        color: initial.color,
      }
    : { ...EMPTY }
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const set = <K extends keyof AccountCreate>(k: K, v: AccountCreate[K]) =>
    setForm(prev => ({ ...prev, [k]: v }))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { setError('Nama akun wajib diisi'); return }
    setSubmitting(true)
    setError('')
    try {
      if (initial) {
        await financeAccounts.update(initial.id, form)
      } else {
        await financeAccounts.create(form)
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
      <Input
        id="acc-name"
        label="Nama Akun"
        value={form.name}
        onChange={e => set('name', e.target.value)}
        placeholder="Contoh: BCA Tabungan"
        required
      />

      <Select
        label="Jenis Akun"
        options={Object.entries(ACCOUNT_TYPE_LABELS).map(([v, l]) => ({ value: v, label: l }))}
        value={form.account_type}
        onChange={e => set('account_type', e.target.value as Account['account_type'])}
      />

      <Input
        id="acc-balance"
        label="Saldo Awal (IDR)"
        type="number"
        min={0}
        step={1}
        value={form.initial_balance ?? ''}
        onChange={e => set('initial_balance', Number(e.target.value))}
      />

      <div className={styles.row}>
        <Input
          id="acc-currency"
          label="Mata Uang"
          value={form.currency}
          onChange={e => set('currency', e.target.value as import('../../../api/finance').Currency)}
          placeholder="IDR"
        />
        <div className={styles.colorWrap}>
          <label className={styles.colorLabel} htmlFor="acc-color">Warna</label>
          <input
            id="acc-color"
            type="color"
            value={form.color ?? '#5a9aab'}
            onChange={e => set('color', e.target.value)}
            className={styles.colorInput}
          />
        </div>
      </div>

      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.actions}>
        <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={submitting}>
          Batal
        </Button>
        <Button type="submit" variant="primary" size="sm" disabled={submitting}>
          {submitting ? 'Menyimpan…' : initial ? 'Simpan Perubahan' : 'Tambah Akun'}
        </Button>
      </div>
    </form>
  )
}
