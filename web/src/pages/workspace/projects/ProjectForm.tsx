import { useState } from 'react'
import { projectsApi, categoriesApi } from '../../../api/workspace'
import type { Project } from '../../../api/workspace'
import { useApiData } from '../../../hooks/useApiData'
import { Input } from '../../../components/Input/Input'
import { Select } from '../../../components/Select/Select'
import { Button } from '../../../components/Button/Button'
import { PROJECT_STATUS_OPTIONS } from '../../domainUtils'
import { useModule } from '../ModuleContext'
import styles from '../workspace.module.css'

interface Props {
  initial?: Project
  onSuccess: () => void
  onCancel: () => void
}

interface FormState {
  name: string
  description: string
  deadline: string
  status: string
  category_id: string
}

export function ProjectForm({ initial, onSuccess, onCancel }: Props) {
  const isEdit = !!initial
  const routeModule = useModule()
  const module = initial?.module ?? routeModule

  const [form, setForm] = useState<FormState>({
    name: initial?.name ?? '',
    description: initial?.description ?? '',
    deadline: initial?.deadline ?? '',
    status: initial?.status ?? 'active',
    category_id: initial?.category_id != null ? String(initial.category_id) : '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [catsState] = useApiData((sig) => categoriesApi.list(module, sig), [module])
  const categories = catsState.status === 'ok' ? catsState.data.categories : []

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(prev => ({ ...prev, [k]: v }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { setError('Nama proyek wajib diisi'); return }
    setSubmitting(true)
    setError('')
    try {
      const payload = {
        module,
        name: form.name.trim(),
        description: form.description,
        deadline: form.deadline || null,
        status: form.status,
        category_id: form.category_id ? Number(form.category_id) : null,
        sort_order: initial?.sort_order ?? 0,
      }
      if (isEdit) {
        await projectsApi.update(initial!.id, payload)
      } else {
        await projectsApi.create(payload)
      }
      onSuccess()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan proyek')
    } finally {
      setSubmitting(false)
    }
  }

  const catOptions = [
    { value: '', label: 'Tanpa kategori' },
    ...categories.map(c => ({ value: String(c.id), label: c.name })),
  ]
  const statusOptions = PROJECT_STATUS_OPTIONS.filter(o => o.value !== '')

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <div className={styles.formField}>
        <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Nama</label>
        <Input
          value={form.name}
          onChange={e => set('name', e.target.value)}
          placeholder="Nama proyek"
        />
      </div>

      {module === 'workspace' && (
        <div className={styles.formField}>
          <label className={styles.formLabel}>Kategori</label>
          <Select
            options={catOptions}
            value={form.category_id}
            onChange={e => set('category_id', e.target.value)}
          />
        </div>
      )}

      <div className={styles.formField}>
        <label className={styles.formLabel}>Status</label>
        <Select
          options={statusOptions}
          value={form.status}
          onChange={e => set('status', e.target.value)}
        />
      </div>

      <div className={styles.formField}>
        <label className={styles.formLabel}>Deadline</label>
        <Input
          type="date"
          value={form.deadline}
          onChange={e => set('deadline', e.target.value)}
        />
      </div>

      <div className={styles.formField}>
        <label className={styles.formLabel}>Deskripsi</label>
        <textarea
          className={styles.textArea}
          value={form.description}
          onChange={e => set('description', e.target.value)}
          placeholder="Deskripsi proyek (opsional)"
          rows={3}
        />
      </div>

      {error && <p className={styles.formError}>{error}</p>}

      <div className={styles.formActions}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Batal</Button>
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? 'Menyimpan…' : isEdit ? 'Simpan' : 'Tambah Proyek'}
        </Button>
      </div>
    </form>
  )
}
