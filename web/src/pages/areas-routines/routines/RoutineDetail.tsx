import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Edit2, Trash2, CheckCircle, Circle, ChevronRight } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { routinesApi, areasApi } from '../../../api/ardspace'
import type { Routine } from '../../../api/ardspace'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { Input } from '../../../components/Input/Input'
import { Drawer } from '../../../components/Drawer/Drawer'
import { Modal } from '../../../components/Modal/Modal'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { useToast } from '../../../components/Toast/Toast'
import { AreaStatusBadge, CADENCE_LABELS, AREA_STATUS_LABELS, fmtDate, fmtMinutes } from '../../domainUtils'
import styles from '../AreasRoutines.module.css'

const todayStr = new Date().toISOString().slice(0, 10)

const DAY_LABELS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

function parseDays(daysStr: string): number[] {
  if (!daysStr) return []
  try { return JSON.parse(daysStr) } catch { return [] }
}

function formatDays(daysStr: string): string {
  const days = parseDays(daysStr)
  if (!days.length) return '—'
  return days.map((d) => DAY_LABELS[d] ?? d).join(', ')
}

function renderChecklist(checklist: string) {
  if (!checklist) return null
  try {
    const items: string[] = JSON.parse(checklist)
    if (Array.isArray(items)) {
      return (
        <ul className={styles.checklistList}>
          {items.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      )
    }
  } catch { /* not json */ }
  return <pre className={styles.checklistText}>{checklist}</pre>
}

const STATUS_FORM_OPTIONS = [
  { value: 'active', label: AREA_STATUS_LABELS.active },
  { value: 'paused', label: AREA_STATUS_LABELS.paused },
  { value: 'archived', label: AREA_STATUS_LABELS.archived },
]

const CADENCE_FORM_OPTIONS = [
  { value: 'daily', label: CADENCE_LABELS.daily },
  { value: 'weekly', label: CADENCE_LABELS.weekly },
  { value: 'weekday', label: CADENCE_LABELS.weekday },
  { value: 'custom', label: CADENCE_LABELS.custom },
]

const DAYS_LIST = [0, 1, 2, 3, 4, 5, 6]

interface RoutineFormData {
  title: string
  area_id: string
  cadence: string
  days: string
  time_window: string
  estimate_minutes: number
  checklist: string
  status: string
  module: string
  description: string
  sort_order: number
}

function fromRoutine(r: Routine): RoutineFormData {
  return {
    title: r.title,
    area_id: r.area_id != null ? String(r.area_id) : '',
    cadence: r.cadence,
    days: r.days,
    time_window: r.time_window,
    estimate_minutes: r.estimate_minutes,
    checklist: r.checklist,
    status: r.status,
    module: r.module,
    description: r.description,
    sort_order: r.sort_order,
  }
}

function selectedDaysArr(daysStr: string): number[] {
  if (!daysStr) return []
  try { return JSON.parse(daysStr) } catch { return [] }
}

function toggleDay(daysStr: string, day: number): string {
  const arr = selectedDaysArr(daysStr)
  const next = arr.includes(day) ? arr.filter((d) => d !== day) : [...arr, day].sort()
  return JSON.stringify(next)
}

export function RoutineDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [form, setForm] = useState<RoutineFormData | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [checkingIn, setCheckingIn] = useState(false)

  const [routineState, reload] = useApiData(
    (sig) => routinesApi.get(Number(id), sig),
    [id, rev],
  )
  const [logsState] = useApiData(
    (sig) => routinesApi.getLogs(Number(id), sig),
    [id, rev],
  )
  const [areasState] = useApiData((sig) => areasApi.list({}, sig), [])

  const areas = areasState.status === 'ok' ? areasState.data.areas : []
  const areaOptions = [
    { value: '', label: 'Tanpa area' },
    ...areas.map((a) => ({ value: String(a.id), label: a.name })),
  ]

  const logs = logsState.status === 'ok' ? logsState.data.logs.slice(0, 10) : []

  function openEdit() {
    if (routineState.status !== 'ok') return
    setForm(fromRoutine(routineState.data))
    setFormError('')
    setEditOpen(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form || !form.title.trim()) { setFormError('Judul wajib diisi'); return }
    setSaving(true)
    setFormError('')
    const payload = {
      title: form.title,
      area_id: form.area_id ? Number(form.area_id) : null,
      cadence: form.cadence,
      days: form.days,
      time_window: form.time_window,
      estimate_minutes: Number(form.estimate_minutes) || 0,
      checklist: form.checklist,
      status: form.status,
      module: form.module,
      description: form.description,
      sort_order: form.sort_order,
    }
    try {
      await routinesApi.update(Number(id), payload)
      setEditOpen(false)
      setRev((r) => r + 1)
      showToast('Rutinitas berhasil diperbarui', 'success')
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Terjadi kesalahan')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await routinesApi.delete(Number(id))
      showToast('Rutinitas berhasil dihapus', 'success')
      navigate('/app/areas-routines/routines')
    } catch {
      showToast('Gagal menghapus rutinitas', 'error')
    } finally {
      setDeleting(false)
    }
  }

  async function handleCheckIn() {
    setCheckingIn(true)
    try {
      await routinesApi.complete(Number(id), todayStr, '')
      setRev((r) => r + 1)
      showToast('Rutinitas selesai hari ini', 'success')
    } catch {
      showToast('Gagal check-in rutinitas', 'error')
    } finally {
      setCheckingIn(false)
    }
  }

  async function handleUndo() {
    setCheckingIn(true)
    try {
      await routinesApi.uncomplete(Number(id), todayStr)
      setRev((r) => r + 1)
      showToast('Check-in dibatalkan', 'info')
    } catch {
      showToast('Gagal membatalkan check-in', 'error')
    } finally {
      setCheckingIn(false)
    }
  }

  const showDays = form && (form.cadence === 'custom' || form.cadence === 'weekly')

  return (
    <div>
      {/* Breadcrumb */}
      <div className={styles.breadcrumb}>
        <Link to="/app/areas-routines" className={styles.breadcrumbLink}>Areas &amp; Routines</Link>
        <ChevronRight size={14} className={styles.breadcrumbSep} />
        <Link to="/app/areas-routines/routines" className={styles.breadcrumbLink}>Rutinitas</Link>
        <ChevronRight size={14} className={styles.breadcrumbSep} />
        <span>{routineState.status === 'ok' ? routineState.data.title : '…'}</span>
      </div>

      <div className={styles.topBar}>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/areas-routines/routines')}>
          <ArrowLeft size={14} /> Kembali
        </Button>
        {routineState.status === 'ok' && (
          <div className={styles.topBarActions}>
            <Button variant="secondary" size="sm" onClick={openEdit}>
              <Edit2 size={14} /> Edit
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={14} /> Hapus
            </Button>
          </div>
        )}
      </div>

      {routineState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {routineState.status === 'error' && <ErrorState message={routineState.message} onRetry={reload} />}

      {routineState.status === 'ok' && (() => {
        const r = routineState.data
        const isDoneToday = r.last_done_date === todayStr
        return (
          <>
            <div className={styles.detailCard}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
                <div>
                  <h2 className={styles.detailName}>{r.title}</h2>
                  <AreaStatusBadge status={r.status} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexShrink: 0 }}>
                  {isDoneToday
                    ? (
                      <>
                        <span className={`${styles.doneIndicator} ${styles.doneIndicatorDone}`}>
                          <CheckCircle size={16} /> Selesai hari ini
                        </span>
                        <Button variant="secondary" size="sm" onClick={handleUndo} disabled={checkingIn}>
                          Batalkan
                        </Button>
                      </>
                    )
                    : (
                      <>
                        <span className={`${styles.doneIndicator} ${styles.doneIndicatorPending}`}>
                          <Circle size={16} /> Belum selesai
                        </span>
                        {r.status === 'active' && (
                          <Button variant="primary" size="sm" onClick={handleCheckIn} disabled={checkingIn}>
                            {checkingIn ? 'Menyimpan…' : 'Selesai Hari Ini'}
                          </Button>
                        )}
                      </>
                    )
                  }
                </div>
              </div>

              <dl className={styles.fields}>
                <dt className={styles.fieldLabel}>Cadence</dt>
                <dd className={styles.fieldValue}>{CADENCE_LABELS[r.cadence] ?? r.cadence}</dd>
                <dt className={styles.fieldLabel}>Hari</dt>
                <dd className={styles.fieldValue}>{formatDays(r.days)}</dd>
                <dt className={styles.fieldLabel}>Jendela Waktu</dt>
                <dd className={styles.fieldValue}>{r.time_window || '—'}</dd>
                <dt className={styles.fieldLabel}>Estimasi</dt>
                <dd className={styles.fieldValue}>{fmtMinutes(r.estimate_minutes)}</dd>
                <dt className={styles.fieldLabel}>Terakhir Selesai</dt>
                <dd className={styles.fieldValue}>{fmtDate(r.last_done_date)}</dd>
              </dl>

              {r.checklist && (
                <div style={{ marginTop: 'var(--space-4)' }}>
                  <p className={styles.fieldLabel} style={{ marginBottom: 'var(--space-2)' }}>Checklist</p>
                  {renderChecklist(r.checklist)}
                </div>
              )}
            </div>

            {/* Recent logs */}
            <div className={styles.section}>
              <h3 className={styles.sectionTitle}>Log Terakhir</h3>
              {logsState.status === 'loading' && <p className={styles.loading}>Memuat log…</p>}
              {logsState.status === 'ok' && logs.length === 0 && (
                <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)' }}>
                  Belum ada log.
                </p>
              )}
              {logs.length > 0 && (
                <ul className={styles.logList}>
                  {logs.map((log) => (
                    <li key={log.id} className={styles.logItem}>
                      <span className={styles.logDate}>{fmtDate(log.done_date)}</span>
                      <span className={styles.logNotes}>{log.notes || '—'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )
      })()}

      {/* Edit Drawer */}
      {form && (
        <Drawer open={editOpen} title="Edit Rutinitas" onClose={() => setEditOpen(false)} width="480px">
          <form className={styles.form} onSubmit={handleSubmit}>
            <Input
              id="edit-routine-title"
              label="Judul *"
              value={form.title}
              onChange={(e) => setForm((f) => f ? { ...f, title: e.target.value } : f)}
              required
            />
            <Select
              id="edit-routine-area"
              label="Area"
              options={areaOptions}
              value={form.area_id}
              onChange={(e) => setForm((f) => f ? { ...f, area_id: e.target.value } : f)}
            />
            <Select
              id="edit-routine-cadence"
              label="Cadence"
              options={CADENCE_FORM_OPTIONS}
              value={form.cadence}
              onChange={(e) => setForm((f) => f ? { ...f, cadence: e.target.value, days: '' } : f)}
            />
            {showDays && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
                <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }}>Hari</span>
                <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                  {DAYS_LIST.map((i) => {
                    const isSelected = selectedDaysArr(form.days).includes(i)
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setForm((f) => f ? { ...f, days: toggleDay(f.days, i) } : f)}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--color-border)',
                          background: isSelected ? 'var(--color-primary)' : 'var(--color-surface)',
                          color: isSelected ? '#fff' : 'var(--color-text-primary)',
                          fontSize: 'var(--font-size-xs)',
                          cursor: 'pointer',
                        }}
                      >
                        {DAY_LABELS[i]}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            <Input
              id="edit-routine-time-window"
              label="Jendela Waktu"
              value={form.time_window}
              onChange={(e) => setForm((f) => f ? { ...f, time_window: e.target.value } : f)}
              placeholder="mis. 07:00-07:30"
            />
            <Input
              id="edit-routine-estimate"
              label="Estimasi (menit)"
              type="number"
              min={0}
              value={form.estimate_minutes || ''}
              onChange={(e) => setForm((f) => f ? { ...f, estimate_minutes: Number(e.target.value) } : f)}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
              <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="edit-routine-checklist">
                Checklist
              </label>
              <textarea
                id="edit-routine-checklist"
                value={form.checklist}
                onChange={(e) => setForm((f) => f ? { ...f, checklist: e.target.value } : f)}
                rows={4}
                style={{
                  width: '100%',
                  padding: 'var(--space-2) var(--space-3)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: 'var(--font-size-sm)',
                  resize: 'vertical',
                  background: 'var(--color-surface)',
                  color: 'var(--color-text-primary)',
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <Select
              id="edit-routine-status"
              label="Status"
              options={STATUS_FORM_OPTIONS}
              value={form.status}
              onChange={(e) => setForm((f) => f ? { ...f, status: e.target.value } : f)}
            />
            {formError && <p className={styles.formError}>{formError}</p>}
            <div className={styles.formActions}>
              <Button type="button" variant="secondary" size="sm" onClick={() => setEditOpen(false)}>Batal</Button>
              <Button type="submit" variant="primary" size="sm" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan Perubahan'}
              </Button>
            </div>
          </form>
        </Drawer>
      )}

      {/* Delete Modal */}
      <Modal open={deleteOpen} title="Hapus Rutinitas" onClose={() => setDeleteOpen(false)} width="400px">
        <p style={{ fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-4)' }}>
          Yakin ingin menghapus rutinitas ini? Log yang ada juga akan ikut terhapus.
        </p>
        <div className={styles.formActions}>
          <Button variant="secondary" size="sm" onClick={() => setDeleteOpen(false)}>Batal</Button>
          <Button variant="primary" size="sm" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Menghapus…' : 'Hapus'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
