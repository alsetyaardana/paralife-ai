import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Edit2, Trash2 } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { areasApi } from '../../../api/ardspace'
import type { Area } from '../../../api/ardspace'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { Input } from '../../../components/Input/Input'
import { Table } from '../../../components/Table/Table'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { Drawer } from '../../../components/Drawer/Drawer'
import { Modal } from '../../../components/Modal/Modal'
import { useToast } from '../../../components/Toast/Toast'
import { AreaStatusBadge, AREA_STATUS_LABELS } from '../../domainUtils'
import styles from '../AreasRoutines.module.css'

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

interface AreaFormData {
  name: string
  purpose: string
  color: string
  status: string
  module: string
  sort_order: number
}

const emptyForm = (): AreaFormData => ({
  name: '',
  purpose: '',
  color: '#6366f1',
  status: 'active',
  module: 'ardspace',
  sort_order: 0,
})

function fromArea(a: Area): AreaFormData {
  return {
    name: a.name,
    purpose: a.purpose,
    color: a.color,
    status: a.status,
    module: a.module,
    sort_order: a.sort_order,
  }
}

export function AreaList() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Area | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Area | null>(null)
  const [form, setForm] = useState<AreaFormData>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleting, setDeleting] = useState(false)

  const [areasState, reload] = useApiData((sig) => areasApi.list({}, sig), [rev])
  const allAreas = areasState.status === 'ok' ? areasState.data.areas : []
  const filtered = statusFilter ? allAreas.filter((a) => a.status === statusFilter) : allAreas

  function openAdd() {
    setForm(emptyForm())
    setFormError('')
    setAddOpen(true)
  }

  function openEdit(a: Area) {
    setForm(fromArea(a))
    setFormError('')
    setEditTarget(a)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { setFormError('Nama wajib diisi'); return }
    setSaving(true)
    setFormError('')
    try {
      if (editTarget) {
        await areasApi.update(editTarget.id, form)
        setEditTarget(null)
        showToast('Area berhasil diperbarui', 'success')
      } else {
        await areasApi.create(form)
        setAddOpen(false)
        showToast('Area berhasil ditambahkan', 'success')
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
      await areasApi.delete(deleteTarget.id)
      setDeleteTarget(null)
      setRev((r) => r + 1)
      showToast('Area berhasil dihapus', 'success')
    } catch {
      showToast('Gagal menghapus area', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const columns = [
    {
      key: 'name',
      header: 'Nama',
      render: (a: Area) => (
        <span style={{ fontWeight: 'var(--font-weight-medium)' }}>{a.name}</span>
      ),
    },
    {
      key: 'purpose',
      header: 'Tujuan',
      render: (a: Area) => (
        <span style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)' }}>
          {a.purpose ? (a.purpose.length > 60 ? a.purpose.slice(0, 60) + '…' : a.purpose) : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (a: Area) => <AreaStatusBadge status={a.status} />,
    },
    {
      key: 'color',
      header: 'Warna',
      render: (a: Area) => (
        <span
          className={styles.colorSwatch}
          style={{ background: a.color || '#ccc' }}
          title={a.color}
        />
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '80px',
      render: (a: Area) => (
        <div style={{ display: 'flex', gap: 'var(--space-1)' }} onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="sm" onClick={() => openEdit(a)} aria-label="Edit">
            <Edit2 size={13} />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(a)} aria-label="Hapus">
            <Trash2 size={13} />
          </Button>
        </div>
      ),
    },
  ]

  const drawerTitle = editTarget ? `Edit Area — ${editTarget.name}` : 'Tambah Area'
  const drawerOpen = addOpen || !!editTarget

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Areas</h2>
          {areasState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{allAreas.length} area</p>
          )}
        </div>
        <div className={styles.pageActions}>
          <Button variant="primary" size="sm" onClick={openAdd}>
            <Plus size={14} /> Tambah Area
          </Button>
        </div>
      </div>

      <div className={styles.filters}>
        <Select
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        />
      </div>

      {areasState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {areasState.status === 'error' && <ErrorState message={areasState.message} onRetry={reload} />}

      {areasState.status === 'ok' && (
        <Table
          columns={columns}
          rows={filtered}
          rowKey={(a) => a.id}
          onRowClick={(a) => navigate(`/app/areas-routines/areas/${a.id}`)}
          emptyState={
            statusFilter ? (
              <EmptyState title="Tidak ada area dengan filter ini" />
            ) : (
              <EmptyState
                title="Belum ada area"
                description="Tambah area pertama untuk mulai mengorganisasi rutinitas."
                action={
                  <Button variant="primary" size="sm" onClick={openAdd}>
                    + Tambah Area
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
        width="440px"
      >
        <form className={styles.form} onSubmit={handleSubmit}>
          <Input
            id="area-name"
            label="Nama *"
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="Nama area"
            required
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="area-purpose">
              Tujuan
            </label>
            <textarea
              id="area-purpose"
              value={form.purpose}
              onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))}
              placeholder="Deskripsi singkat tujuan area ini"
              rows={3}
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="area-color">
              Warna
            </label>
            <input
              id="area-color"
              type="color"
              value={form.color}
              onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
              style={{ width: 48, height: 36, border: 'none', padding: 0, cursor: 'pointer', background: 'none' }}
            />
          </div>
          <Select
            id="area-status"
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
              {saving ? 'Menyimpan…' : editTarget ? 'Simpan Perubahan' : 'Tambah Area'}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Delete confirmation */}
      <Modal
        open={!!deleteTarget}
        title="Hapus Area"
        onClose={() => setDeleteTarget(null)}
        width="400px"
      >
        <p style={{ fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-4)' }}>
          Yakin ingin menghapus area <strong>{deleteTarget?.name}</strong>? Tindakan ini tidak dapat dibatalkan.
        </p>
        <div className={styles.formActions}>
          <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)}>
            Batal
          </Button>
          <Button variant="primary" size="sm" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Menghapus…' : 'Hapus'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
