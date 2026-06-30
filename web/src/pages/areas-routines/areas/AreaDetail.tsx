import { useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { ArrowLeft, Edit2, Trash2, ChevronRight } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { areasApi } from '../../../api/ardspace'
import type { Area } from '../../../api/ardspace'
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

interface AreaFormData {
  name: string
  purpose: string
  color: string
  status: string
  module: string
  sort_order: number
}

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

export function AreaDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [form, setForm] = useState<AreaFormData | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [deleting, setDeleting] = useState(false)

  const [areaState, reload] = useApiData(
    (sig) => areasApi.get(Number(id), sig),
    [id, rev],
  )

  function openEdit() {
    if (areaState.status !== 'ok') return
    setForm(fromArea(areaState.data))
    setFormError('')
    setEditOpen(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form || !form.name.trim()) { setFormError('Nama wajib diisi'); return }
    setSaving(true)
    setFormError('')
    try {
      await areasApi.update(Number(id), form)
      setEditOpen(false)
      setRev((r) => r + 1)
      showToast('Area berhasil diperbarui', 'success')
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Terjadi kesalahan')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await areasApi.delete(Number(id))
      showToast('Area berhasil dihapus', 'success')
      navigate('/app/areas-routines/areas')
    } catch {
      showToast('Gagal menghapus area', 'error')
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
        <Link to="/app/areas-routines/areas" className={styles.breadcrumbLink}>Areas</Link>
        <ChevronRight size={14} className={styles.breadcrumbSep} />
        <span>{areaState.status === 'ok' ? areaState.data.name : '…'}</span>
      </div>

      <div className={styles.topBar}>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/areas-routines/areas')}>
          <ArrowLeft size={14} /> Kembali
        </Button>
        {areaState.status === 'ok' && (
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

      {areaState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {areaState.status === 'error' && <ErrorState message={areaState.message} onRetry={reload} />}

      {areaState.status === 'ok' && (() => {
        const area = areaState.data
        return (
          <>
            <div className={styles.detailCard}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
                <span
                  style={{
                    display: 'inline-block',
                    width: 24,
                    height: 24,
                    borderRadius: 4,
                    background: area.color || '#ccc',
                    border: '1px solid var(--color-border)',
                    flexShrink: 0,
                  }}
                />
                <h2 className={styles.detailName}>{area.name}</h2>
                <AreaStatusBadge status={area.status} />
              </div>
              {area.purpose && (
                <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-secondary)', margin: '0 0 var(--space-3)' }}>
                  {area.purpose}
                </p>
              )}
              <dl className={styles.fields}>
                <dt className={styles.fieldLabel}>Modul</dt>
                <dd className={styles.fieldValue}>{area.module}</dd>
                <dt className={styles.fieldLabel}>Warna</dt>
                <dd className={styles.fieldValue}>
                  <span className={styles.colorSwatch} style={{ background: area.color }} /> {area.color}
                </dd>
              </dl>
            </div>

            {/* Related routines */}
            {area.routines && area.routines.length > 0 && (
              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Rutinitas ({area.routines.length})</h3>
                <ul className={styles.relatedList}>
                  {area.routines.map((r) => (
                    <li key={r.id} className={styles.relatedItem}>
                      <Link to={`/app/areas-routines/routines/${r.id}`} className={styles.relatedLink}>
                        {r.title}
                      </Link>
                      <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-secondary)' }}>
                        {r.cadence}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Related playbooks */}
            {area.playbooks && area.playbooks.length > 0 && (
              <div className={styles.section}>
                <h3 className={styles.sectionTitle}>Playbook ({area.playbooks.length})</h3>
                <ul className={styles.relatedList}>
                  {area.playbooks.map((p) => (
                    <li key={p.id} className={styles.relatedItem}>
                      <Link to={`/app/areas-routines/playbooks/${p.id}`} className={styles.relatedLink}>
                        {p.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )
      })()}

      {/* Edit Drawer */}
      {form && (
        <Drawer open={editOpen} title="Edit Area" onClose={() => setEditOpen(false)} width="440px">
          <form className={styles.form} onSubmit={handleSubmit}>
            <Input
              id="edit-area-name"
              label="Nama *"
              value={form.name}
              onChange={(e) => setForm((f) => f ? { ...f, name: e.target.value } : f)}
              required
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
              <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="edit-area-purpose">
                Tujuan
              </label>
              <textarea
                id="edit-area-purpose"
                value={form.purpose}
                onChange={(e) => setForm((f) => f ? { ...f, purpose: e.target.value } : f)}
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
              <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'var(--font-weight-medium)' }} htmlFor="edit-area-color">
                Warna
              </label>
              <input
                id="edit-area-color"
                type="color"
                value={form.color}
                onChange={(e) => setForm((f) => f ? { ...f, color: e.target.value } : f)}
                style={{ width: 48, height: 36, border: 'none', padding: 0, cursor: 'pointer', background: 'none' }}
              />
            </div>
            <Select
              id="edit-area-status"
              label="Status"
              options={STATUS_FORM_OPTIONS}
              value={form.status}
              onChange={(e) => setForm((f) => f ? { ...f, status: e.target.value } : f)}
            />
            {formError && <p className={styles.formError}>{formError}</p>}
            <div className={styles.formActions}>
              <Button type="button" variant="secondary" size="sm" onClick={() => setEditOpen(false)}>
                Batal
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan Perubahan'}
              </Button>
            </div>
          </form>
        </Drawer>
      )}

      {/* Delete Modal */}
      <Modal open={deleteOpen} title="Hapus Area" onClose={() => setDeleteOpen(false)} width="400px">
        <p style={{ fontSize: 'var(--font-size-sm)', marginBottom: 'var(--space-4)' }}>
          Yakin ingin menghapus area ini? Tindakan ini tidak dapat dibatalkan.
        </p>
        <div className={styles.formActions}>
          <Button variant="secondary" size="sm" onClick={() => setDeleteOpen(false)}>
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
