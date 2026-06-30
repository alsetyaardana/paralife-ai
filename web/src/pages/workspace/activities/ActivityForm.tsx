import { useState } from 'react'
import { activitiesApi } from '../../../api/workspace'
import type { Activity } from '../../../api/workspace'
import { Input } from '../../../components/Input/Input'
import { Select } from '../../../components/Select/Select'
import { Button } from '../../../components/Button/Button'
import { TASK_STATUS_OPTIONS, QUADRANT_OPTIONS, ACTIVITY_TYPE_LABELS } from '../../domainUtils'
import styles from '../workspace.module.css'

interface Props {
  initial?: Activity
  onSuccess: () => void
  onCancel: () => void
}

interface FormState {
  title: string
  activity_type: string
  quadrant: string
  status: string
  deadline: string
  timebox_date: string
  timebox_start: string
  timebox_end: string
  estimate_minutes: string
  notes: string
  outcome: string
}

const ACTIVITY_TYPE_OPTIONS = Object.entries(ACTIVITY_TYPE_LABELS).map(([value, label]) => ({
  value, label,
}))

export function ActivityForm({ initial, onSuccess, onCancel }: Props) {
  const isEdit = !!initial

  const [form, setForm] = useState<FormState>({
    title: initial?.title ?? '',
    activity_type: initial?.activity_type ?? 'general_task',
    quadrant: initial?.quadrant ?? 'Q2',
    status: initial?.status ?? 'todo',
    deadline: initial?.deadline ?? '',
    timebox_date: initial?.timebox_date ?? '',
    timebox_start: initial?.timebox_start ?? '',
    timebox_end: initial?.timebox_end ?? '',
    estimate_minutes: initial?.estimate_minutes ? String(initial.estimate_minutes) : '',
    notes: initial?.notes ?? '',
    outcome: initial?.outcome ?? '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(prev => ({ ...prev, [k]: v }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) { setError('Judul aktivitas wajib diisi'); return }
    setSubmitting(true)
    setError('')
    try {
      const payload = {
        module: 'workspace' as const,
        category_id: initial?.category_id ?? null,
        activity_type: form.activity_type,
        title: form.title.trim(),
        quadrant: form.quadrant,
        status: form.status,
        deadline: form.deadline || null,
        timebox_date: form.timebox_date || null,
        timebox_start: form.timebox_start || null,
        timebox_end: form.timebox_end || null,
        estimate_minutes: form.estimate_minutes ? Number(form.estimate_minutes) : 0,
        actual_minutes: initial?.actual_minutes ?? 0,
        notes: form.notes,
        outcome: form.outcome,
      }
      if (isEdit) {
        await activitiesApi.update(initial!.id, payload)
      } else {
        await activitiesApi.create(payload)
      }
      onSuccess()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan aktivitas')
    } finally {
      setSubmitting(false)
    }
  }

  const statusOptions = TASK_STATUS_OPTIONS.filter(o => o.value !== '')
  const quadrantOptions = QUADRANT_OPTIONS.filter(o => o.value !== '')

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <div className={styles.formField}>
        <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Judul</label>
        <Input
          value={form.title}
          onChange={e => set('title', e.target.value)}
          placeholder="Judul aktivitas"
        />
      </div>

      <div className={styles.formRow}>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Tipe Aktivitas</label>
          <Select
            options={ACTIVITY_TYPE_OPTIONS}
            value={form.activity_type}
            onChange={e => set('activity_type', e.target.value)}
          />
        </div>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Status</label>
          <Select
            options={statusOptions}
            value={form.status}
            onChange={e => set('status', e.target.value)}
          />
        </div>
      </div>

      <div className={styles.formField}>
        <label className={styles.formLabel}>Kuadran</label>
        <Select
          options={quadrantOptions}
          value={form.quadrant}
          onChange={e => set('quadrant', e.target.value)}
        />
      </div>

      <div className={styles.formRow}>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Deadline</label>
          <Input
            type="date"
            value={form.deadline}
            onChange={e => set('deadline', e.target.value)}
          />
        </div>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Tanggal Timebox</label>
          <Input
            type="date"
            value={form.timebox_date}
            onChange={e => set('timebox_date', e.target.value)}
          />
        </div>
      </div>

      <div className={styles.formRow}>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Mulai (HH:MM)</label>
          <Input
            type="time"
            value={form.timebox_start}
            onChange={e => set('timebox_start', e.target.value)}
          />
        </div>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Selesai (HH:MM)</label>
          <Input
            type="time"
            value={form.timebox_end}
            onChange={e => set('timebox_end', e.target.value)}
          />
        </div>
      </div>

      <div className={styles.formField}>
        <label className={styles.formLabel}>Estimasi (menit)</label>
        <Input
          type="number"
          min="0"
          value={form.estimate_minutes}
          onChange={e => set('estimate_minutes', e.target.value)}
          placeholder="mis. 60"
        />
      </div>

      <div className={styles.formField}>
        <label className={styles.formLabel}>Catatan</label>
        <textarea
          className={styles.textArea}
          value={form.notes}
          onChange={e => set('notes', e.target.value)}
          placeholder="Catatan (opsional)"
          rows={2}
        />
      </div>

      <div className={styles.formField}>
        <label className={styles.formLabel}>Hasil / Outcome</label>
        <textarea
          className={styles.textArea}
          value={form.outcome}
          onChange={e => set('outcome', e.target.value)}
          placeholder="Hasil yang dicapai (opsional)"
          rows={2}
        />
      </div>

      {error && <p className={styles.formError}>{error}</p>}

      <div className={styles.formActions}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Batal</Button>
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? 'Menyimpan…' : isEdit ? 'Simpan' : 'Tambah Aktivitas'}
        </Button>
      </div>
    </form>
  )
}
