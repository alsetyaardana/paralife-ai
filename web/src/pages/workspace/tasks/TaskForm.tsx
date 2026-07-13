import { useState } from 'react'
import { tasksApi } from '../../../api/workspace'
import type { Task, Project } from '../../../api/workspace'
import { Input } from '../../../components/Input/Input'
import { Select } from '../../../components/Select/Select'
import { Button } from '../../../components/Button/Button'
import { TASK_STATUS_OPTIONS, TASK_STATUS_HELPER, QUADRANT_OPTIONS } from '../../domainUtils'
import styles from '../workspace.module.css'

interface Props {
  projects: Project[]
  initial?: Task
  defaultProjectId?: number
  onSuccess: () => void
  onCancel: () => void
}

interface FormState {
  project_id: string
  title: string
  quadrant: string
  status: string
  deadline: string
  timebox_date: string
  timebox_start: string
  timebox_end: string
  estimate_minutes: string
  actual_minutes: string
  notes: string
}

export function TaskForm({ projects, initial, defaultProjectId, onSuccess, onCancel }: Props) {
  const isEdit = !!initial

  const [form, setForm] = useState<FormState>({
    project_id: initial?.project_id != null ? String(initial.project_id) : (defaultProjectId != null ? String(defaultProjectId) : (projects[0]?.id != null ? String(projects[0].id) : '')),
    title: initial?.title ?? '',
    quadrant: initial?.quadrant ?? 'Q2',
    status: initial?.status ?? 'todo',
    deadline: initial?.deadline ?? '',
    timebox_date: initial?.timebox_date ?? '',
    timebox_start: initial?.timebox_start ?? '',
    timebox_end: initial?.timebox_end ?? '',
    estimate_minutes: initial?.estimate_minutes ? String(initial.estimate_minutes) : '',
    actual_minutes: initial?.actual_minutes ? String(initial.actual_minutes) : '',
    notes: initial?.notes ?? '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(prev => ({ ...prev, [k]: v }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) { setError('Judul task wajib diisi'); return }
    if (!form.project_id) { setError('Proyek wajib dipilih'); return }
    setSubmitting(true)
    setError('')
    try {
      const payload = {
        project_id: Number(form.project_id),
        module: 'workspace' as const,
        activity_type: initial?.activity_type ?? 'task',
        title: form.title.trim(),
        quadrant: form.quadrant,
        status: form.status,
        deadline: form.deadline || null,
        timebox_date: form.timebox_date || null,
        timebox_start: form.timebox_start || null,
        timebox_end: form.timebox_end || null,
        estimate_minutes: form.estimate_minutes ? Number(form.estimate_minutes) : 0,
        actual_minutes: form.actual_minutes ? Math.max(0, Number(form.actual_minutes)) : 0,
        progress: initial?.progress ?? 0,
        notes: form.notes,
      }
      if (isEdit) {
        await tasksApi.update(initial!.id, payload)
      } else {
        await tasksApi.create(payload)
      }
      onSuccess()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan task')
    } finally {
      setSubmitting(false)
    }
  }

  const projectOptions = [
    { value: '', label: 'Pilih proyek…' },
    ...projects.map(p => ({ value: String(p.id), label: p.name })),
  ]
  const statusOptions = TASK_STATUS_OPTIONS.filter(o => o.value !== '')
  const quadrantOptions = QUADRANT_OPTIONS.filter(o => o.value !== '')

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <div className={styles.formField}>
        <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Proyek</label>
        <Select
          options={projectOptions}
          value={form.project_id}
          onChange={e => set('project_id', e.target.value)}
        />
      </div>

      <div className={styles.formField}>
        <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Judul</label>
        <Input
          value={form.title}
          onChange={e => set('title', e.target.value)}
          placeholder="Judul task"
        />
      </div>

      <div className={styles.formRow}>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Kuadran</label>
          <Select
            options={quadrantOptions}
            value={form.quadrant}
            onChange={e => set('quadrant', e.target.value)}
          />
        </div>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Status</label>
          <Select
            options={statusOptions}
            value={form.status}
            onChange={e => set('status', e.target.value)}
          />
          {TASK_STATUS_HELPER[form.status] && (
            <p className={styles.formHint}>{TASK_STATUS_HELPER[form.status]}</p>
          )}
        </div>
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

      <div className={styles.formRow}>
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
          <label className={styles.formLabel}>Waktu aktual (menit)</label>
          <Input
            type="number"
            min="0"
            value={form.actual_minutes}
            onChange={e => set('actual_minutes', e.target.value)}
            placeholder="mis. 45"
          />
          <p className={styles.formHint}>Isi setelah task dikerjakan.</p>
        </div>
      </div>

      <div className={styles.formField}>
        <label className={styles.formLabel}>Catatan</label>
        <textarea
          className={styles.textArea}
          value={form.notes}
          onChange={e => set('notes', e.target.value)}
          placeholder="Catatan (opsional)"
          rows={3}
        />
      </div>

      {error && <p className={styles.formError}>{error}</p>}

      <div className={styles.formActions}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Batal</Button>
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? 'Menyimpan…' : isEdit ? 'Simpan' : 'Tambah Task'}
        </Button>
      </div>
    </form>
  )
}
