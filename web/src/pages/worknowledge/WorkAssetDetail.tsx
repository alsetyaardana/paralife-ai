import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApiData } from '../../hooks/useApiData'
import { worknowledgeApi } from '../../api/worknowledge'
import type { WorkAsset, WorkAssetUpdateIn } from '../../api/worknowledge'
import { Button } from '../../components/Button/Button'
import { Badge } from '../../components/Badge/Badge'
import { Drawer } from '../../components/Drawer/Drawer'
import { Input } from '../../components/Input/Input'
import { Select } from '../../components/Select/Select'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import { useToast } from '../../components/Toast/Toast'
import styles from './worknowledge.module.css'

const ASSET_TYPE_OPTIONS = [
  { value: 'deck', label: 'Deck' },
  { value: 'datasheet', label: 'Datasheet' },
  { value: 'document', label: 'Dokumen' },
  { value: 'image', label: 'Gambar' },
  { value: 'link', label: 'Link' },
  { value: 'other', label: 'Lainnya' },
]

const STATUS_OPTIONS = [
  { value: 'ready', label: 'Siap' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Diarsipkan' },
]

const MODULE_OPTIONS = [
  { value: '', label: 'Tidak ada' },
  { value: 'workspace', label: 'Workspace' },
  { value: 'ardspace', label: 'Ardspace' },
]

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

interface EditFormState {
  title: string
  asset_type: string
  category: string
  tags: string
  description: string
  related_module: string
  status: string
}

export function WorkAssetDetail() {
  const { assetId } = useParams<{ assetId: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState<EditFormState | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  const [assetState, reload] = useApiData(
    (sig) => worknowledgeApi.get(Number(assetId), sig),
    [assetId, rev],
  )

  const asset: WorkAsset | null = assetState.status === 'ok' ? assetState.data : null

  function openEdit(a: WorkAsset) {
    setEditForm({
      title: a.title,
      asset_type: a.asset_type,
      category: a.category,
      tags: a.tags,
      description: a.description,
      related_module: a.related_module,
      status: a.status,
    })
    setSaveError('')
    setEditOpen(true)
  }

  function setField<K extends keyof EditFormState>(k: K, v: EditFormState[K]) {
    setEditForm(prev => prev ? { ...prev, [k]: v } : prev)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!editForm || !asset) return
    if (!editForm.title.trim()) { setSaveError('Judul wajib diisi'); return }
    setSaving(true)
    setSaveError('')
    try {
      const payload: WorkAssetUpdateIn = {
        title: editForm.title.trim(),
        asset_type: editForm.asset_type,
        category: editForm.category,
        tags: editForm.tags,
        description: editForm.description,
        related_module: editForm.related_module,
        related_project_id: asset.related_project_id,
        status: editForm.status,
      }
      await worknowledgeApi.update(asset.id, payload)
      showToast('Asset berhasil diperbarui', 'success')
      setEditOpen(false)
      setRev(r => r + 1)
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!asset) return
    if (!window.confirm(`Hapus asset "${asset.title}"? File akan dihapus permanen.`)) return
    try {
      await worknowledgeApi.delete(asset.id)
      showToast('Asset dihapus', 'success')
      navigate('/app/worknowledge')
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus asset', 'error')
    }
  }

  if (assetState.status === 'loading') {
    return <div>{Array.from({ length: 3 }).map((_, i) => <SkeletonRow key={i} cols={3} />)}</div>
  }
  if (assetState.status === 'error') {
    return <ErrorState message={assetState.message} onRetry={reload} />
  }
  if (!asset) return null

  return (
    <div className={styles.detailWrap}>
      <a href="/app/worknowledge" onClick={e => { e.preventDefault(); navigate('/app/worknowledge') }} className={styles.backLink}>
        ← Kembali ke daftar
      </a>

      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>{asset.title}</h2>
          <p className={styles.pageSubtitle}>{asset.category || asset.asset_type}</p>
        </div>
        <div className={styles.actionBar}>
          <Button variant="secondary" size="sm" onClick={() => openEdit(asset)}>Edit Metadata</Button>
          {asset.previewable && (
            <a href={asset.preview_url} target="_blank" rel="noopener noreferrer">
              <Button variant="secondary" size="sm">Preview</Button>
            </a>
          )}
          <a href={asset.download_url} download>
            <Button variant="primary" size="sm">Unduh</Button>
          </a>
          <Button variant="danger" size="sm" onClick={handleDelete}>Hapus</Button>
        </div>
      </div>

      <div className={styles.detailMeta}>
        <Badge color={asset.status === 'ready' ? 'success' : asset.status === 'draft' ? 'default' : 'warning'}>
          {asset.status}
        </Badge>
        <Badge color="default">{asset.asset_type}</Badge>
        {asset.related_module && (
          <Badge color="info">{asset.related_module}</Badge>
        )}
        {asset.tags && (
          <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
            {asset.tags}
          </span>
        )}
      </div>

      <div className={styles.fileInfo}>
        <div>
          <div className={styles.fileName}>{asset.original_name}</div>
          <div className={styles.fileSize}>{fmtSize(asset.file_size)} · {asset.mime_type}</div>
        </div>
      </div>

      {asset.description && (
        <div>
          <p className={styles.sectionTitle}>Deskripsi</p>
          <div className={styles.descriptionBlock}>{asset.description}</div>
        </div>
      )}

      <Drawer open={editOpen} title="Edit Metadata Asset" onClose={() => setEditOpen(false)} width="500px">
        {editForm && (
          <form className={styles.form} onSubmit={handleSave}>
            <div className={styles.formField}>
              <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Judul</label>
              <Input value={editForm.title} onChange={e => setField('title', e.target.value)} />
            </div>

            <div className={styles.formRow}>
              <div className={styles.formField}>
                <label className={styles.formLabel}>Tipe</label>
                <Select options={ASSET_TYPE_OPTIONS} value={editForm.asset_type} onChange={e => setField('asset_type', e.target.value)} />
              </div>
              <div className={styles.formField}>
                <label className={styles.formLabel}>Status</label>
                <Select options={STATUS_OPTIONS} value={editForm.status} onChange={e => setField('status', e.target.value)} />
              </div>
            </div>

            <div className={styles.formRow}>
              <div className={styles.formField}>
                <label className={styles.formLabel}>Kategori</label>
                <Input value={editForm.category} onChange={e => setField('category', e.target.value)} />
              </div>
              <div className={styles.formField}>
                <label className={styles.formLabel}>Modul terkait</label>
                <Select options={MODULE_OPTIONS} value={editForm.related_module} onChange={e => setField('related_module', e.target.value)} />
              </div>
            </div>

            <div className={styles.formField}>
              <label className={styles.formLabel}>Tags</label>
              <Input value={editForm.tags} onChange={e => setField('tags', e.target.value)} />
            </div>

            <div className={styles.formField}>
              <label className={styles.formLabel}>Deskripsi</label>
              <textarea
                className={styles.textArea}
                value={editForm.description}
                onChange={e => setField('description', e.target.value)}
                rows={3}
              />
            </div>

            {saveError && <p className={styles.formError}>{saveError}</p>}

            <div className={styles.formActions}>
              <Button type="button" variant="secondary" onClick={() => setEditOpen(false)} disabled={saving}>Batal</Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan'}
              </Button>
            </div>
          </form>
        )}
      </Drawer>
    </div>
  )
}
