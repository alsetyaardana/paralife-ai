import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Edit2, Trash2, ChevronRight } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { playbooksApi, areasApi } from '../../../api/ardspace'
import type { Playbook } from '../../../api/ardspace'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { Input } from '../../../components/Input/Input'
import { Drawer } from '../../../components/Drawer/Drawer'
import { Modal } from '../../../components/Modal/Modal'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { useToast } from '../../../components/Toast/Toast'
import { AreaStatusBadge, AREA_STATUS_LABELS } from '../../domainUtils'
import styles from '../AreasRoutines.module.css'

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

export function PlaybookDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [form, setForm] = useState<PlaybookFormData | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleting, setDeleting] = useState(false)

  const [playbookState, reload] = useApiData(
    (sig) => playbooksApi.get(Number(id), sig),
    [id, rev],
  )
  const [areasState] = useApiData((sig) => areasApi.list({}, sig), [])

  const areas = areasState.status === 'ok' ? areasState.data.areas : []
  const areaOptions = [
    { value: '', label: 'Tanpa area' },
    ...areas.map((a) => ({ value: String(a.id), label: a.name })),
  ]
  const areaMap = Object.fromEntries(areas.map((a) => [a.id, a.name]))

  function openEdit() {
    if (playbookState.status !== 'ok') return
    setForm(fromPlaybook(playbookState.data))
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
      await playbooksApi.update(Number(id), payload)
      setEditOpen(false)
      setRev((r) => r + 1)
      showToast('Playbook berhasil diperbarui', 'success')
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Terjadi kesalahan')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await playbooksApi.delete(Number(id))
      showToast('Playbook berhasil dihapus', 'success')
      navigate('/app/areas-routines/playbooks')
    } catch {
      showToast('Gagal menghapus playbook', 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      {/* Breadcrumb */}
      <div className={styles.breadcrumb}>
        <Link to="/app/areas-routines" className={styles.breadcrumbLink}>Areas &amp; Routines</Link>
        <ChevronRight size={14} className={styles.breadcrumbSep} />
        <Link to="/app/areas-routines/playbooks" className={styles.breadcrumbLink}>Playbook</Link>
        <ChevronRight size={14} className={styles.breadcrumbSep} />
        <span>{playbookState.status === 'ok' ? playbookState.data.title : '…'}</span>
      </div>

      <div className={styles.topBar}>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/areas-routines/playbooks')}>
          <ArrowLeft size={14} /> Kembali
        </Button>
        {playbookState.status === 'ok' && (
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

      {playbookState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {playbookState.status === 'error' && <ErrorState message={playbookState.message} onRetry={reload} />}

      {playbookState.status === 'ok' && (() => {
        const p = playbookState.data
        return (
          <div className={styles.detailCard}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
              <div>
                <h2 className={styles.detailName}>{p.title}</h2>
                <AreaStatusBadge status={p.status} />
              </div>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)', flexShrink: 0 }}>
                v{p.version}
              </span>
            </div>

            {p.purpose && (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)', margin: '0 0 var(--space-4)' }}>
                {p.purpose}
              </p>
            )}

            <dl className={styles.fields}>
              {p.area_id && (
                <>
                  <dt className={styles.fieldLabel}>Area</dt>
                  <dd className={styles.fieldValue}>{areaMap[p.area_id] ?? p.area_id}</dd>
                </>
              )}
              <dt className={styles.fieldLabel}>Modul</dt>
              <dd className={styles.fieldValue}>{p.module}</dd>
              {p.change_note && (
                <>
                  <dt className={styles.fieldLabel}>Catatan Perubahan</dt>
                  <dd className={styles.fieldValue}>{p.change_note}</dd>
                </>
              )}
            </dl>

            {p.trigger_context && (
              <div style={{ marginTop: 'var(--space-4)' }}>
                <p className={styles.fieldLabel} style={{ marginBottom: 'var(--space-2)' }}>Konteks Pemicu</p>
                <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-primary)', whiteSpace: 'pre-wrap', margin: 0 }}>
                  {p.trigger_context}
                </p>
              </div>
            )}

            {p.checklist && (
              <div style={{ marginTop: 'var(--space-4)' }}>
                <p className={styles.fieldLabel} style={{ marginBottom: 'var(--space-2)' }}>Checklist</p>
                {renderChecklist(p.checklist)}
              </div>
            )}

            {p.expected_output && (
              <div style={{ marginTop: 'var(--space-4)' }}>
                <p className={styles.fieldLabel} style={{ marginBottom: 'var(--space-2)' }}>Output yang Diharapkan</p>
                <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-primary)', whiteSpace: 'pre-wrap', margin: 0 }}>
                  {p.expected_output}
                </p>
              </div>
            )}
          </div>
        )
      })()}

      {/* Edit Drawer */}
      {form && (
        <Drawer open={editOpen} title="Edit Playbook" onClose={() => setEditOpen(false)} width="480px">
          <form className={styles.form} onSubmit={handleSubmit}>
            <Input
              id="edit-pb-title"
              label="Judul *"
              value={form.title}
              onChange={(e) => setForm((f) => f ? { ...f, title: e.target.value } : f)}
              required
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
              <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="edit-pb-purpose">Tujuan</label>
              <textarea id="edit-pb-purpose" value={form.purpose}
                onChange={(e) => setForm((f) => f ? { ...f, purpose: e.target.value } : f)}
                rows={2}
                style={{ width: '100%', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)', resize: 'vertical', background: 'var(--color-surface)', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
              <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="edit-pb-trigger">Konteks Pemicu</label>
              <textarea id="edit-pb-trigger" value={form.trigger_context}
                onChange={(e) => setForm((f) => f ? { ...f, trigger_context: e.target.value } : f)}
                rows={3}
                style={{ width: '100%', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)', resize: 'vertical', background: 'var(--color-surface)', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
              <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="edit-pb-checklist">Checklist</label>
              <textarea id="edit-pb-checklist" value={form.checklist}
                onChange={(e) => setForm((f) => f ? { ...f, checklist: e.target.value } : f)}
                rows={4}
                style={{ width: '100%', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)', resize: 'vertical', background: 'var(--color-surface)', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
              />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
              <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="edit-pb-output">Output yang Diharapkan</label>
              <textarea id="edit-pb-output" value={form.expected_output}
                onChange={(e) => setForm((f) => f ? { ...f, expected_output: e.target.value } : f)}
                rows={2}
                style={{ width: '100%', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', fontSize: 'var(--font-size-sm)', resize: 'vertical', background: 'var(--color-surface)', color: 'var(--color-text-primary)', boxSizing: 'border-box' }}
              />
            </div>
            <Input
              id="edit-pb-change-note"
              label="Catatan Perubahan"
              value={form.change_note}
              onChange={(e) => setForm((f) => f ? { ...f, change_note: e.target.value } : f)}
              placeholder="Apa yang berubah di versi ini?"
            />
            <Select
              id="edit-pb-area"
              label="Area (opsional)"
              options={areaOptions}
              value={form.area_id}
              onChange={(e) => setForm((f) => f ? { ...f, area_id: e.target.value } : f)}
            />
            <Select
              id="edit-pb-status"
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
      <Modal open={deleteOpen} title="Hapus Playbook" onClose={() => setDeleteOpen(false)} width="400px">
        <p style={{ fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-4)' }}>
          Yakin ingin menghapus playbook ini? Tindakan ini tidak dapat dibatalkan.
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
