import { useEffect, useRef, useState } from 'react'
import { activitiesApi, categoriesApi } from '../../../api/workspace'
import type { Activity } from '../../../api/workspace'
import { useApiData } from '../../../hooks/useApiData'
import { Input } from '../../../components/Input/Input'
import { Select } from '../../../components/Select/Select'
import { Button } from '../../../components/Button/Button'
import { TASK_STATUS_OPTIONS, TASK_STATUS_HELPER, QUADRANT_OPTIONS, ACTIVITY_TYPE_LABELS, ACTIVITY_TYPE_OPTIONS as CANONICAL_TYPE_OPTIONS } from '../../domainUtils'
import { useModule } from '../ModuleContext'
import styles from '../workspace.module.css'

interface Props {
  initial?: Activity
  /** Called after a successful save that should close the editor (legacy
   * single-button callers use this as their only save handler). */
  onSuccess: () => void
  onCancel: () => void
  /** Renders a two-column "Struktur & Jadwal" / "Konteks & Hasil" layout
   * instead of the legacy single-column stack — used by the large edit modal. */
  twoColumn?: boolean
  /** Adds a "Simpan" button that saves without closing, alongside "Simpan &
   * Tutup". When omitted, a single legacy submit button is shown instead. */
  saveAndClose?: boolean
  /** Called after "Simpan" (stay open) succeeds, with the server response. */
  onSavedStayOpen?: (activity: Activity) => void
  /** Reports live dirty state so a wrapping modal can gate unsaved-close. */
  onDirtyChange?: (dirty: boolean) => void
}

interface FormState {
  title: string
  activity_type: string
  category_id: string
  quadrant: string
  status: string
  deadline: string
  timebox_date: string
  timebox_start: string
  timebox_end: string
  estimate_minutes: string
  actual_minutes: string
  notes: string
  outcome: string
}

function toFormState(initial: Activity | undefined): FormState {
  return {
    title: initial?.title ?? '',
    activity_type: initial?.activity_type ?? 'task',
    category_id: initial?.category_id != null ? String(initial.category_id) : '',
    quadrant: initial?.quadrant ?? 'Q2',
    status: initial?.status ?? 'todo',
    deadline: initial?.deadline ?? '',
    timebox_date: initial?.timebox_date ?? '',
    timebox_start: initial?.timebox_start ?? '',
    timebox_end: initial?.timebox_end ?? '',
    estimate_minutes: initial?.estimate_minutes ? String(initial.estimate_minutes) : '',
    actual_minutes: initial?.actual_minutes ? String(initial.actual_minutes) : '',
    notes: initial?.notes ?? '',
    outcome: initial?.outcome ?? '',
  }
}

export function ActivityForm({ initial, onSuccess, onCancel, twoColumn, saveAndClose, onSavedStayOpen, onDirtyChange }: Props) {
  const module = useModule()
  const requiresCategory = module === 'workspace'

  // Tracks the entity being edited across a "stay open" save — the first
  // Simpan on a create form must not create a second row on the next click.
  const [savedId, setSavedId] = useState<number | null>(initial?.id ?? null)
  const isEdit = savedId != null

  const [form, setForm] = useState<FormState>(() => toFormState(initial))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const categorySelectRef = useRef<HTMLSelectElement>(null)
  const baselineRef = useRef(JSON.stringify(form))

  const dirty = JSON.stringify(form) !== baselineRef.current
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])

  const [catsState] = useApiData(
    (sig) => requiresCategory ? categoriesApi.list('workspace', sig) : Promise.resolve({ categories: [] }),
    [requiresCategory],
  )
  const categories = catsState.status === 'ok' ? catsState.data.categories : []

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(prev => ({ ...prev, [k]: v }))
  }

  async function submit(stayOpen: boolean) {
    if (!form.title.trim()) { setError('Judul aktivitas wajib diisi'); return }
    if (requiresCategory && !form.category_id) {
      setCategoryError('Kategori wajib dipilih')
      setError('')
      categorySelectRef.current?.focus()
      return
    }
    setSubmitting(true)
    setError('')
    setCategoryError('')
    try {
      const payload = {
        module,
        category_id: requiresCategory ? Number(form.category_id) : null,
        activity_type: form.activity_type,
        title: form.title.trim(),
        quadrant: form.quadrant,
        status: form.status,
        deadline: form.deadline || null,
        timebox_date: form.timebox_date || null,
        timebox_start: form.timebox_start || null,
        timebox_end: form.timebox_end || null,
        estimate_minutes: form.estimate_minutes ? Number(form.estimate_minutes) : 0,
        actual_minutes: form.actual_minutes ? Math.max(0, Number(form.actual_minutes)) : 0,
        notes: form.notes,
        outcome: form.outcome,
      }
      const saved = isEdit ? await activitiesApi.update(savedId!, payload) : await activitiesApi.create(payload)
      setSavedId(saved.id)
      baselineRef.current = JSON.stringify(form)
      if (stayOpen) {
        onSavedStayOpen?.(saved)
      } else {
        onSuccess()
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan aktivitas')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    // Native form submission (Enter key, or the first submit button) maps to
    // "stay open" in Save & Close mode — "Simpan & Tutup" is a plain button
    // with its own explicit handler so it never fires from Enter by accident.
    await submit(saveAndClose ?? false)
  }

  const statusOptions = TASK_STATUS_OPTIONS.filter(o => o.value !== '')
  const quadrantOptions = QUADRANT_OPTIONS.filter(o => o.value !== '')
  // Keep editing a legacy (pre-M5A) type value possible without forcing a
  // silent change — show it alongside the canonical list if it's not one
  // of the canonical values already.
  const typeOptions = CANONICAL_TYPE_OPTIONS.some(o => o.value === form.activity_type) || !form.activity_type
    ? CANONICAL_TYPE_OPTIONS
    : [{ value: form.activity_type, label: ACTIVITY_TYPE_LABELS[form.activity_type] ?? form.activity_type }, ...CANONICAL_TYPE_OPTIONS]
  const categoryOptions = [
    { value: '', label: catsState.status === 'loading' ? 'Memuat kategori...' : 'Pilih kategori' },
    ...categories.map(c => ({ value: String(c.id), label: c.name })),
  ]
  const categoryDisabled = catsState.status === 'loading' || categories.length === 0

  const structureFields = (
    <>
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
            options={typeOptions}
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
          {TASK_STATUS_HELPER[form.status] && (
            <p className={styles.formHint}>{TASK_STATUS_HELPER[form.status]}</p>
          )}
        </div>
      </div>

      <div className={styles.formRow}>
        {requiresCategory && (
          <div className={styles.formField}>
            <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Kategori</label>
            <Select
              ref={categorySelectRef}
              options={categoryOptions}
              value={form.category_id}
              onChange={e => {
                set('category_id', e.target.value)
                if (e.target.value) setCategoryError('')
              }}
              disabled={categoryDisabled}
            />
            {categoryError && <p className={styles.formError}>{categoryError}</p>}
            {catsState.status === 'error' && <p className={styles.formError}>{catsState.message}</p>}
            {catsState.status === 'ok' && categories.length === 0 && (
              <p className={styles.formError}>Belum ada kategori Workspace. Buat kategori terlebih dahulu.</p>
            )}
          </div>
        )}
        <div className={styles.formField}>
          <label className={styles.formLabel}>Kuadran</label>
          <Select
            options={quadrantOptions}
            value={form.quadrant}
            onChange={e => set('quadrant', e.target.value)}
          />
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
          <p className={styles.formHint}>Isi setelah aktivitas dikerjakan.</p>
        </div>
      </div>
    </>
  )

  const contextFields = (
    <>
      <div className={styles.formField}>
        <label className={styles.formLabel}>Catatan</label>
        <textarea
          className={styles.textArea}
          value={form.notes}
          onChange={e => set('notes', e.target.value)}
          placeholder="Catatan (opsional)"
          rows={twoColumn ? 6 : 2}
        />
      </div>

      <div className={styles.formField}>
        <label className={styles.formLabel}>Hasil / Outcome</label>
        <textarea
          className={styles.textArea}
          value={form.outcome}
          onChange={e => set('outcome', e.target.value)}
          placeholder="Hasil yang dicapai (opsional)"
          rows={twoColumn ? 6 : 2}
        />
      </div>
    </>
  )

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      {twoColumn ? (
        <div className={styles.formColumns}>
          <div className={styles.formColLeft}>{structureFields}</div>
          <div className={styles.formColRight}>{contextFields}</div>
        </div>
      ) : (
        <>
          {structureFields}
          {contextFields}
        </>
      )}

      {error && <p className={styles.formError}>{error}</p>}

      <div className={styles.formActions}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Batal</Button>
        {saveAndClose ? (
          <>
            <Button type="submit" variant="secondary" disabled={submitting}>
              {submitting ? 'Menyimpan…' : 'Simpan'}
            </Button>
            <Button type="button" variant="primary" disabled={submitting} onClick={() => submit(false)}>
              Simpan & Tutup
            </Button>
          </>
        ) : (
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Menyimpan…' : isEdit ? 'Simpan' : 'Tambah Aktivitas'}
          </Button>
        )}
      </div>
    </form>
  )
}
