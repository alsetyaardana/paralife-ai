import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Edit2, Trash2, CheckCircle } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { routinesApi, areasApi } from '../../../api/ardspace'
import type { Routine } from '../../../api/ardspace'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { Input } from '../../../components/Input/Input'
import { Table } from '../../../components/Table/Table'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { Drawer } from '../../../components/Drawer/Drawer'
import { Modal } from '../../../components/Modal/Modal'
import { useToast } from '../../../components/Toast/Toast'
import { AreaStatusBadge, CADENCE_LABELS, AREA_STATUS_LABELS, fmtDate } from '../../domainUtils'
import styles from '../AreasRoutines.module.css'

const todayStr = new Date().toISOString().slice(0, 10)

const STATUS_OPTIONS = [
  { value: '', label: 'Semua status' },
  { value: 'active', label: AREA_STATUS_LABELS.active },
  { value: 'paused', label: AREA_STATUS_LABELS.paused },
  { value: 'archived', label: AREA_STATUS_LABELS.archived },
]

const STATUS_FORM_OPTIONS = [
  { value: 'active', label: AREA_STATUS_LABELS.active },
  { value: 'paused', label: AREA_STATUS_LABELS.paused },
  { value: 'archived', label: AREA_STATUS_LABELS.archived },
]

const CADENCE_OPTIONS = [
  { value: '', label: 'Semua cadence' },
  { value: 'daily', label: CADENCE_LABELS.daily },
  { value: 'weekly', label: CADENCE_LABELS.weekly },
  { value: 'weekday', label: CADENCE_LABELS.weekday },
  { value: 'custom', label: CADENCE_LABELS.custom },
]

const CADENCE_FORM_OPTIONS = [
  { value: 'daily', label: CADENCE_LABELS.daily },
  { value: 'weekly', label: CADENCE_LABELS.weekly },
  { value: 'weekday', label: CADENCE_LABELS.weekday },
  { value: 'custom', label: CADENCE_LABELS.custom },
]

const DAY_LABELS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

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

const emptyForm = (): RoutineFormData => ({
  title: '',
  area_id: '',
  cadence: 'daily',
  days: '',
  time_window: '',
  estimate_minutes: 0,
  checklist: '',
  status: 'active',
  module: 'ardspace',
  description: '',
  sort_order: 0,
})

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

function selectedDays(daysStr: string): number[] {
  if (!daysStr) return []
  try { return JSON.parse(daysStr) } catch { return [] }
}

function toggleDay(daysStr: string, day: number): string {
  const arr = selectedDays(daysStr)
  const next = arr.includes(day) ? arr.filter((d) => d !== day) : [...arr, day].sort()
  return JSON.stringify(next)
}

export function RoutineList() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [cadenceFilter, setCadenceFilter] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Routine | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Routine | null>(null)
  const [form, setForm] = useState<RoutineFormData>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [checkingIn, setCheckingIn] = useState<Set<number>>(new Set())

  const [routinesState, reload] = useApiData((sig) => routinesApi.list({}, sig), [rev])
  const [areasState] = useApiData((sig) => areasApi.list({}, sig), [rev])

  const allRoutines = routinesState.status === 'ok' ? routinesState.data.routines : []
  const areas = areasState.status === 'ok' ? areasState.data.areas : []
  const areaOptions = [
    { value: '', label: 'Tanpa area' },
    ...areas.map((a) => ({ value: String(a.id), label: a.name })),
  ]

  let filtered = allRoutines
  if (statusFilter) filtered = filtered.filter((r) => r.status === statusFilter)
  if (cadenceFilter) filtered = filtered.filter((r) => r.cadence === cadenceFilter)

  function openAdd() {
    setForm(emptyForm())
    setFormError('')
    setAddOpen(true)
  }

  function openEdit(r: Routine) {
    setForm(fromRoutine(r))
    setFormError('')
    setEditTarget(r)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) { setFormError('Judul wajib diisi'); return }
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
      if (editTarget) {
        await routinesApi.update(editTarget.id, payload)
        setEditTarget(null)
        showToast('Rutinitas berhasil diperbarui', 'success')
      } else {
        await routinesApi.create(payload)
        setAddOpen(false)
        showToast('Rutinitas berhasil ditambahkan', 'success')
      }
      setRev((r) => r + 1)
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Terjadi kesalahan')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await routinesApi.delete(deleteTarget.id)
      setDeleteTarget(null)
      setRev((r) => r + 1)
      showToast('Rutinitas berhasil dihapus', 'success')
    } catch {
      showToast('Gagal menghapus rutinitas', 'error')
    } finally {
      setDeleting(false)
    }
  }

  async function handleCheckIn(routine: Routine) {
    setCheckingIn((s) => new Set(s).add(routine.id))
    try {
      await routinesApi.complete(routine.id, todayStr, '')
      setRev((r) => r + 1)
      showToast(`"${routine.title}" selesai hari ini`, 'success')
    } catch {
      showToast('Gagal check-in rutinitas', 'error')
    } finally {
      setCheckingIn((s) => { const n = new Set(s); n.delete(routine.id); return n })
    }
  }

  const showDays = form.cadence === 'custom' || form.cadence === 'weekly'

  const columns = [
    {
      key: 'title',
      header: 'Judul',
      render: (r: Routine) => (
        <span style={{ fontWeight: 'var(--font-weight-medium)' }}>{r.title}</span>
      ),
    },
    {
      key: 'cadence',
      header: 'Cadence',
      render: (r: Routine) => CADENCE_LABELS[r.cadence] ?? r.cadence,
    },
    {
      key: 'time_window',
      header: 'Jadwal',
      render: (r: Routine) => r.time_window || '—',
    },
    {
      key: 'status',
      header: 'Status',
      render: (r: Routine) => <AreaStatusBadge status={r.status} />,
    },
    {
      key: 'last_done_date',
      header: 'Terakhir selesai',
      render: (r: Routine) => fmtDate(r.last_done_date),
    },
    {
      key: 'actions',
      header: '',
      width: '120px',
      render: (r: Routine) => {
        const isDone = r.last_done_date === todayStr
        return (
          <div style={{ display: 'flex', gap: 'var(--space-1)' }} onClick={(e) => e.stopPropagation()}>
            {!isDone && r.status === 'active' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleCheckIn(r)}
                disabled={checkingIn.has(r.id)}
                title="Selesai hari ini"
              >
                <CheckCircle size={13} />
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => openEdit(r)} aria-label="Edit">
              <Edit2 size={13} />
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(r)} aria-label="Hapus">
              <Trash2 size={13} />
            </Button>
          </div>
        )
      },
    },
  ]

  const drawerOpen = addOpen || !!editTarget
  const drawerTitle = editTarget ? `Edit Rutinitas — ${editTarget.title}` : 'Tambah Rutinitas'

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Rutinitas</h2>
          {routinesState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{allRoutines.length} rutinitas</p>
          )}
        </div>
        <div className={styles.pageActions}>
          <Button variant="primary" size="sm" onClick={openAdd}>
            <Plus size={14} /> Tambah Rutinitas
          </Button>
        </div>
      </div>

      <div className={styles.filters}>
        <Select
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        />
        <Select
          options={CADENCE_OPTIONS}
          value={cadenceFilter}
          onChange={(e) => setCadenceFilter(e.target.value)}
        />
      </div>

      {routinesState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {routinesState.status === 'error' && <ErrorState message={routinesState.message} onRetry={reload} />}

      {routinesState.status === 'ok' && (
        <Table
          columns={columns}
          rows={filtered}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/app/areas-routines/routines/${r.id}`)}
          emptyState={
            statusFilter || cadenceFilter ? (
              <EmptyState title="Tidak ada rutinitas dengan filter ini" />
            ) : (
              <EmptyState
                title="Belum ada rutinitas"
                description="Tambah rutinitas pertama untuk mulai membangun kebiasaan."
                action={
                  <Button variant="primary" size="sm" onClick={openAdd}>
                    + Tambah Rutinitas
                  </Button>
                }
              />
            )
          }
        />
      )}

      {/* Add / Edit Drawer */}
      <Drawer
        open={drawerOpen}
        title={drawerTitle}
        onClose={() => { setAddOpen(false); setEditTarget(null) }}
        width="480px"
      >
        <form className={styles.form} onSubmit={handleSubmit}>
          <Input
            id="routine-title"
            label="Judul *"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Judul rutinitas"
            required
          />
          <Select
            id="routine-area"
            label="Area"
            options={areaOptions}
            value={form.area_id}
            onChange={(e) => setForm((f) => ({ ...f, area_id: e.target.value }))}
          />
          <Select
            id="routine-cadence"
            label="Cadence"
            options={CADENCE_FORM_OPTIONS}
            value={form.cadence}
            onChange={(e) => setForm((f) => ({ ...f, cadence: e.target.value, days: '' }))}
          />
          {showDays && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
              <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }}>
                Hari
              </span>
              <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                {DAY_LABELS.map((label, i) => {
                  const isSelected = selectedDays(form.days).includes(i)
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, days: toggleDay(f.days, i) }))}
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
                      {label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <Input
            id="routine-time-window"
            label="Jendela Waktu"
            value={form.time_window}
            onChange={(e) => setForm((f) => ({ ...f, time_window: e.target.value }))}
            placeholder="mis. 07:00-07:30"
          />
          <Input
            id="routine-estimate"
            label="Estimasi (menit)"
            type="number"
            min={0}
            value={form.estimate_minutes || ''}
            onChange={(e) => setForm((f) => ({ ...f, estimate_minutes: Number(e.target.value) }))}
            placeholder="30"
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="routine-checklist">
              Checklist
            </label>
            <textarea
              id="routine-checklist"
              value={form.checklist}
              onChange={(e) => setForm((f) => ({ ...f, checklist: e.target.value }))}
              placeholder='JSON array mis. ["Langkah 1","Langkah 2"] atau teks biasa'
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
            id="routine-status"
            label="Status"
            options={STATUS_FORM_OPTIONS}
            value={form.status}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
          />
          {formError && <p className={styles.formError}>{formError}</p>}
          <div className={styles.formActions}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => { setAddOpen(false); setEditTarget(null) }}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? 'Menyimpan…' : editTarget ? 'Simpan Perubahan' : 'Tambah Rutinitas'}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Delete confirmation */}
      <Modal
        open={!!deleteTarget}
        title="Hapus Rutinitas"
        onClose={() => setDeleteTarget(null)}
        width="400px"
      >
        <p style={{ fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-4)' }}>
          Yakin ingin menghapus rutinitas <strong>{deleteTarget?.title}</strong>? Tindakan ini tidak dapat dibatalkan.
        </p>
        <div className={styles.formActions}>
          <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)}>Batal</Button>
          <Button variant="primary" size="sm" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Menghapus…' : 'Hapus'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
