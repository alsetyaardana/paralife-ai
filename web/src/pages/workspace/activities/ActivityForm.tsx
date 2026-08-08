import { useEffect, useRef, useState } from 'react'
import { activitiesApi, categoriesApi } from '../../../api/workspace'
import type { Activity } from '../../../api/workspace'
import { Input } from '../../../components/Input/Input'
import { Select } from '../../../components/Select/Select'
import { Button } from '../../../components/Button/Button'
import { RelationCombobox } from '../../../components/RelationCombobox/RelationCombobox'
import { MarkdownEditor } from '../../../components/MarkdownEditor/MarkdownEditor'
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
  const [categoryLabel, setCategoryLabel] = useState(initial?.category_name ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const categoryComboboxRef = useRef<HTMLInputElement>(null)
  const baselineRef = useRef(JSON.stringify(form))

  const dirty = JSON.stringify(form) !== baselineRef.current
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(prev => ({ ...prev, [k]: v }))
  }

  async function submit(stayOpen: boolean) {
    if (!form.title.trim()) { setError('Judul aktivitas wajib diisi'); return }
    if (requiresCategory && !form.category_id) {
      setCategoryError('Kategori wajib dipilih')
      setError('')
      categoryComboboxRef.current?.focus()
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
            <RelationCombobox
              ref={categoryComboboxRef}
              aria-label="Kategori"
              placeholder="Cari kategori..."
              value={form.category_id}
              selectedLabel={categoryLabel}
              onChange={(value, label) => {
                set('category_id', value)
                setCategoryLabel(label)
                if (value) setCategoryError('')
              }}
              emptyOptionLabel="Pilih kategori..."
              fetchPage={(params, signal) => categoriesApi.options({ module: 'workspace', ...params }, signal)}
            />
            {categoryError && <p className={styles.formError}>{categoryError}</p>}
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
          <label className={styles.formLabel}>Start Date</label>
          <Input
            type="date"
            value={form.timebox_date}
            onChange={e => {
              const v = e.target.value
              // Auto-fill End Date to match Start Date whenever Start Date
              // changes to a value and End Date is currently empty — never
              // overwrite a value the user already chose.
              if (v && !form.deadline) {
                setForm(prev => ({ ...prev, timebox_date: v, deadline: v }))
              } else {
                set('timebox_date', v)
              }
            }}
          />
        </div>
        <div className={styles.formField}>
          <label className={styles.formLabel}>End Date</label>
          <Input
            type="date"
            value={form.deadline}
            onChange={e => set('deadline', e.target.value)}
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
        <label className={styles.formLabel}>Goals</label>
        <MarkdownEditor
          value={form.notes}
          onChange={v => set('notes', v)}
          textAreaClassName={styles.textArea}
          placeholder="Catatan (opsional)"
          rows={twoColumn ? 6 : 2}
          entityType="activity"
          entityId={savedId}
        />
      </div>

      <div className={styles.formField}>
        <label className={styles.formLabel}>Hasil / Outcome</label>
        <MarkdownEditor
          value={form.outcome}
          onChange={v => set('outcome', v)}
          textAreaClassName={styles.textArea}
          placeholder="Hasil yang dicapai (opsional)"
          rows={twoColumn ? 6 : 2}
          entityType="activity"
          entityId={savedId}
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
