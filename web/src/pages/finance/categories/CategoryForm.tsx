import React, { useState } from 'react'
import { Input } from '../../../components/Input/Input'
import { Select } from '../../../components/Select/Select'
import { Button } from '../../../components/Button/Button'
import { financeCategories } from '../../../api/finance'
import type { FinanceCategory, CategoryDirection } from '../../../api/finance'
import { mapApiError } from '../financeUtils'
import styles from './CategoryForm.module.css'

interface Props {
  initial?: FinanceCategory
  onSuccess: () => void
  onCancel: () => void
}

export function CategoryForm({ initial, onSuccess, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [direction, setDirection] = useState<CategoryDirection>(initial?.direction ?? 'expense')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) { setError('Nama wajib diisi'); return }
    setSubmitting(true)
    setError('')
    try {
      if (initial) {
        await financeCategories.update(initial.id, { name, direction })
      } else {
        await financeCategories.create({ name, direction })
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
        id="cat-name"
        label="Nama Kategori"
        value={name}
        onChange={e => setName(e.target.value)}
        placeholder="Contoh: Makan & Minum"
        required
      />

      <Select
        label="Arah"
        options={[
          { value: 'expense', label: 'Pengeluaran' },
          { value: 'income',  label: 'Pemasukan' },
          { value: 'both',    label: 'Keduanya' },
        ]}
        value={direction}
        onChange={e => setDirection(e.target.value as CategoryDirection)}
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
