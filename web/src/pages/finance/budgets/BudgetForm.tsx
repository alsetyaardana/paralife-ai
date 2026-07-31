import React, { useState } from 'react'
import { Input } from '../../../components/Input/Input'
import { Select } from '../../../components/Select/Select'
import { Button } from '../../../components/Button/Button'
import { financeBudgets, financeCategories } from '../../../api/finance'
import type { Budget, FinanceCategory } from '../../../api/finance'
import { useApiData } from '../../../hooks/useApiData'
import { mapApiError } from '../financeUtils'
import styles from './BudgetForm.module.css'

interface Props {
  initial?: Budget
  onSuccess: () => void
  onCancel: () => void
}

export function BudgetForm({ initial, onSuccess, onCancel }: Props) {
  const [categoryId, setCategoryId] = useState<string>(
    initial ? String(initial.category_id ?? '') : '',
  )
  const [monthlyAmount, setMonthlyAmount] = useState<string>(
    initial ? String(initial.monthly_amount) : '',
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [catsState] = useApiData(
    (sig) => financeCategories.list('expense', sig),
    [],
  )
  const cats: FinanceCategory[] = catsState.status === 'ok' ? catsState.data.filter(c => c.is_active) : []

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const amount = Number(monthlyAmount)
    if (!amount || amount <= 0) { setError('Budget bulanan harus lebih dari 0'); return }
    setSubmitting(true)
    setError('')
    try {
      if (initial) {
        await financeBudgets.update(initial.id, { monthly_amount: amount })
      } else {
        await financeBudgets.create({
          category_id: categoryId ? Number(categoryId) : null,
          monthly_amount: amount,
        })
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
        label="Kategori"
        options={[
          { value: '', label: 'Overall (semua pengeluaran)' },
          ...cats.map(c => ({ value: String(c.id), label: c.name })),
        ]}
        value={categoryId}
        onChange={e => setCategoryId(e.target.value)}
        disabled={!!initial}
      />

      <Input
        id="budget-monthly-amount"
        label="Budget Bulanan (IDR)"
        type="number"
        value={monthlyAmount}
        onChange={e => setMonthlyAmount(e.target.value)}
        placeholder="Contoh: 2000000"
        required
      />

      {error && <p className={styles.error}>{error}</p>}

      <div className={styles.actions}>
        <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={submitting}>Batal</Button>
        <Button type="submit" variant="primary" size="sm" disabled={submitting}>
          {submitting ? 'Menyimpan…' : initial ? 'Simpan' : 'Tambah'}
        </Button>
      </div>
    </form>
  )
}
