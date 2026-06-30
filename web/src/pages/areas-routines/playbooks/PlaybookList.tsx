import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Edit2, Trash2 } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { playbooksApi, areasApi } from '../../../api/ardspace'
import type { Playbook } from '../../../api/ardspace'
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

interface PlaybookFormData {
  title: string
  purpose: string
  trigger_context: string
  checklist: string
  expected_output: string
  default_task_pattern: string
  status: string
  module: string
  area_id: string
  change_note: string
  sort_order: number
}

const emptyForm = (): PlaybookFormData => ({
  title: '',
  purpose: '',
  trigger_context: '',
  checklist: '',
  expected_output: '',
  default_task_pattern: '',
  status: 'active',
  module: 'workspace',
  area_id: '',
  change_note: '',
  sort_order: 0,
})

function fromPlaybook(p: Playbook): PlaybookFormData {
  return {
    title: p.title,
    purpose: p.purpose,
    trigger_context: p.trigger_context,
    checklist: p.checklist,
    expected_output: p.expected_output,
    default_task_pattern: p.default_task_pattern,
    status: p.status,
    module: p.module,
    area_id: p.area_id != null ? String(p.area_id) : '',
    change_note: p.change_note,
    sort_order: p.sort_order,
  }
}

export function PlaybookList() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Playbook | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Playbook | null>(null)
  const [form, setForm] = useState<PlaybookFormData>(emptyForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleting, setDeleting] = useState(false)

  const [playbooksState, reload] = useApiData((sig) => playbooksApi.list({}, sig), [rev])
  const [areasState] = useApiData((sig) => areasApi.list({}, sig), [rev])

  const allPlaybooks = playbooksState.status === 'ok' ? playbooksState.data.playbooks : []
  const areas = areasState.status === 'ok' ? areasState.data.areas : []
  const areaOptions = [
    { value: '', label: 'Tanpa area' },
    ...areas.map((a) => ({ value: String(a.id), label: a.name })),
  ]

  const filtered = statusFilter ? allPlaybooks.filter((p) => p.status === statusFilter) : allPlaybooks

  function openAdd() {
    setForm(emptyForm())
    setFormError('')
    setAddOpen(true)
  }

  function openEdit(p: Playbook) {
    setForm(fromPlaybook(p))
    setFormError('')
    setEditTarget(p)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) { setFormError('Judul wajib diisi'); return }
    setSaving(true)
    setFormError('')
    const payload = {
      title: form.title,
      purpose: form.purpose,
      trigger_context: form.trigger_context,
      checklist: form.checklist,
      expected_output: form.expected_output,
      default_task_pattern: form.default_task_pattern,
      status: form.status,
      module: 'workspace',
      area_id: form.area_id ? Number(form.area_id) : null,
      change_note: form.change_note,
      sort_order: form.sort_order,
    }
    try {
      if (editTarget) {
        await playbooksApi.update(editTarget.id, payload)
        setEditTarget(null)
        showToast('Playbook berhasil diperbarui', 'success')
      } else {
        await playbooksApi.create(payload)
        setAddOpen(false)
        showToast('Playbook berhasil ditambahkan', 'success')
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
      await playbooksApi.delete(deleteTarget.id)
      setDeleteTarget(null)
      setRev((r) => r + 1)
      showToast('Playbook berhasil dihapus', 'success')
    } catch {
      showToast('Gagal menghapus playbook', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const areaMap = Object.fromEntries(areas.map((a) => [a.id, a.name]))

  const columns = [
    {
      key: 'title',
      header: 'Judul',
      render: (p: Playbook) => (
        <span style={{ fontWeight: 'var(--font-weight-medium)' }}>{p.title}</span>
      ),
    },
    {
      key: 'purpose',
      header: 'Tujuan',
      render: (p: Playbook) => (
        <span style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sm)' }}>
          {p.purpose ? (p.purpose.length > 60 ? p.purpose.slice(0, 60) + '…' : p.purpose) : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p: Playbook) => <AreaStatusBadge status={p.status} />,
    },
    {
      key: 'version',
      header: 'Versi',
      render: (p: Playbook) => `v${p.version}`,
    },
    {
      key: 'area',
      header: 'Area',
      render: (p: Playbook) => p.area_id ? (areaMap[p.area_id] ?? p.area_id) : '—',
    },
    {
      key: 'actions',
      header: '',
      width: '80px',
      render: (p: Playbook) => (
        <div style={{ display: 'flex', gap: 'var(--space-1)' }} onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="sm" onClick={() => openEdit(p)} aria-label="Edit">
            <Edit2 size={13} />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(p)} aria-label="Hapus">
            <Trash2 size={13} />
          </Button>
        </div>
      ),
    },
  ]

  const drawerOpen = addOpen || !!editTarget
  const drawerTitle = editTarget ? `Edit Playbook — ${editTarget.title}` : 'Tambah Playbook'

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Playbook</h2>
          {playbooksState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{allPlaybooks.length} playbook</p>
          )}
        </div>
        <div className={styles.pageActions}>
          <Button variant="primary" size="sm" onClick={openAdd}>
            <Plus size={14} /> Tambah Playbook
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

      {playbooksState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {playbooksState.status === 'error' && <ErrorState message={playbooksState.message} onRetry={reload} />}

      {playbooksState.status === 'ok' && (
        <Table
          columns={columns}
          rows={filtered}
          rowKey={(p) => p.id}
          onRowClick={(p) => navigate(`/app/areas-routines/playbooks/${p.id}`)}
          emptyState={
            statusFilter ? (
              <EmptyState title="Tidak ada playbook dengan filter ini" />
            ) : (
              <EmptyState
                title="Belum ada playbook"
                description="Tambah playbook untuk mendokumentasikan alur kerja berulang."
                action={
                  <Button variant="primary" size="sm" onClick={openAdd}>
                    + Tambah Playbook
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
            id="pb-title"
            label="Judul *"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Judul playbook"
            required
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="pb-purpose">Tujuan</label>
            <textarea id="pb-purpose" value={form.purpose}
              onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))}
              rows={2}
              style={{ width: '100%', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)', resize: 'vertical', background: 'var(--color-surface)', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="pb-trigger">Konteks Pemicu</label>
            <textarea id="pb-trigger" value={form.trigger_context}
              onChange={(e) => setForm((f) => ({ ...f, trigger_context: e.target.value }))}
              rows={3}
              placeholder="Kapan playbook ini digunakan?"
              style={{ width: '100%', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)', resize: 'vertical', background: 'var(--color-surface)', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="pb-checklist">Checklist</label>
            <textarea id="pb-checklist" value={form.checklist}
              onChange={(e) => setForm((f) => ({ ...f, checklist: e.target.value }))}
              rows={4}
              placeholder='JSON array mis. ["Langkah 1","Langkah 2"] atau teks biasa'
              style={{ width: '100%', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)', resize: 'vertical', background: 'var(--color-surface)', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
            <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="pb-output">Output yang Diharapkan</label>
            <textarea id="pb-output" value={form.expected_output}
              onChange={(e) => setForm((f) => ({ ...f, expected_output: e.target.value }))}
              rows={2}
              style={{ width: '100%', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)', resize: 'vertical', background: 'var(--color-surface)', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
            />
          </div>
          <Select id="pb-area" label="Area (opsional)" options={areaOptions} value={form.area_id}
            onChange={(e) => setForm((f) => ({ ...f, area_id: e.target.value }))}
          />
          <Select id="pb-status" label="Status" options={STATUS_FORM_OPTIONS} value={form.status}
            onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
          />
          {formError && <p className={styles.formError}>{formError}</p>}
          <div className={styles.formActions}>
            <Button type="button" variant="secondary" size="sm" onClick={() => { setAddOpen(false); setEditTarget(null) }}>
              Batal
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving}>
              {saving ? 'Menyimpan…' : editTarget ? 'Simpan Perubahan' : 'Tambah Playbook'}
            </Button>
          </div>
        </form>
      </Drawer>

      {/* Delete confirmation */}
      <Modal open={!!deleteTarget} title="Hapus Playbook" onClose={() => setDeleteTarget(null)} width="400px">
        <p style={{ fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-4)' }}>
          Yakin ingin menghapus playbook <strong>{deleteTarget?.title}</strong>? Tindakan ini tidak dapat dibatalkan.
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
