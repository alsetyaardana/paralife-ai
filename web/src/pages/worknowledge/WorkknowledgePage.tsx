import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Eye, Search } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import { worknowledgeApi } from '../../api/worknowledge'
import type { WorkAsset } from '../../api/worknowledge'
import { Table } from '../../components/Table/Table'
import { Select } from '../../components/Select/Select'
import { Badge } from '../../components/Badge/Badge'
import { Button } from '../../components/Button/Button'
import { Drawer } from '../../components/Drawer/Drawer'
import { Input } from '../../components/Input/Input'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import { EmptyState } from '../../components/EmptyState/EmptyState'
import { useToast } from '../../components/Toast/Toast'
import styles from './worknowledge.module.css'
import { usePageTitle } from '../../shell/ShellTitleContext'

const ASSET_TYPE_OPTIONS = [
  { value: '', label: 'Semua tipe' },
  { value: 'deck', label: 'Deck' },
  { value: 'datasheet', label: 'Datasheet' },
  { value: 'document', label: 'Dokumen' },
  { value: 'image', label: 'Gambar' },
  { value: 'link', label: 'Link' },
  { value: 'other', label: 'Lainnya' },
]

const STATUS_OPTIONS = [
  { value: '', label: 'Semua status' },
  { value: 'ready', label: 'Siap' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Diarsipkan' },
]

const MODULE_OPTIONS = [
  { value: '', label: 'Semua modul' },
  { value: 'workspace', label: 'Workspace' },
  { value: 'ardspace', label: 'Ardspace' },
]

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

interface UploadFormState {
  title: string
  asset_type: string
  category: string
  tags: string
  description: string
  related_module: string
  status: string
}

export function WorkknowledgePage() {
  usePageTitle('Workbook')
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [assetType, setAssetType] = useState('')
  const [status, setStatus] = useState('')
  const [relatedModule, setRelatedModule] = useState('')
  const [q, setQ] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [rev, setRev] = useState(0)
  const [uploadOpen, setUploadOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploadForm, setUploadForm] = useState<UploadFormState>({
    title: '',
    asset_type: 'deck',
    category: '',
    tags: '',
    description: '',
    related_module: '',
    status: 'ready',
  })
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')

  const [assetsState, reload] = useApiData(
    (sig) => worknowledgeApi.list({
      asset_type: assetType || undefined,
      status: status || undefined,
      related_module: relatedModule || undefined,
      q: q || undefined,
    }, sig),
    [assetType, status, relatedModule, q, rev],
  )

  function handleSearchChange(v: string) {
    setSearchInput(v)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => setQ(v), 350)
  }

  const assets = assetsState.status === 'ok' ? assetsState.data.work_assets : []
  const hasFilters = !!(assetType || status || relatedModule || q)

  function clearFilters() {
    setAssetType('')
    setStatus('')
    setRelatedModule('')
    setQ('')
    setSearchInput('')
  }

  function setField<K extends keyof UploadFormState>(k: K, v: UploadFormState[K]) {
    setUploadForm(prev => ({ ...prev, [k]: v }))
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault()
    const file = fileRef.current?.files?.[0]
    if (!uploadForm.title.trim()) { setUploadError('Judul wajib diisi'); return }
    if (!file) { setUploadError('File wajib dipilih'); return }
    setUploading(true)
    setUploadError('')
    try {
      const formData = new FormData()
      formData.append('title', uploadForm.title.trim())
      formData.append('asset_type', uploadForm.asset_type)
      formData.append('category', uploadForm.category)
      formData.append('tags', uploadForm.tags)
      formData.append('description', uploadForm.description)
      formData.append('related_module', uploadForm.related_module)
      formData.append('status', uploadForm.status)
      formData.append('file', file)
      await worknowledgeApi.create(formData)
      showToast('Asset berhasil diunggah', 'success')
      setUploadOpen(false)
      setUploadForm({ title: '', asset_type: 'deck', category: '', tags: '', description: '', related_module: '', status: 'ready' })
      setRev(r => r + 1)
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Gagal mengunggah asset')
    } finally {
      setUploading(false)
    }
  }

  const columns = [
    {
      key: 'title',
      header: 'Judul',
      render: (row: WorkAsset) => <span style={{ fontWeight: 500 }}>{row.title}</span>,
    },
    {
      key: 'asset_type',
      header: 'Tipe',
      width: '100px',
      render: (row: WorkAsset) => (
        <Badge color="default">{row.asset_type}</Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '100px',
      render: (row: WorkAsset) => (
        <Badge color={row.status === 'ready' ? 'success' : row.status === 'draft' ? 'default' : 'warning'}>
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'original_name',
      header: 'File',
      width: '200px',
      render: (row: WorkAsset) => (
        <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
          {row.original_name} ({fmtSize(row.file_size)})
        </span>
      ),
    },
    {
      key: 'related_module',
      header: 'Modul',
      width: '110px',
      render: (row: WorkAsset) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {row.related_module || '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '48px',
      render: (row: WorkAsset) =>
        row.previewable ? (
          <button
            title="Preview"
            onClick={e => { e.stopPropagation(); window.open(row.preview_url, '_blank', 'noopener') }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-primary)', padding: 'var(--space-1)', display: 'flex', alignItems: 'center' }}
          >
            <Eye size={16} />
          </button>
        ) : null,
    },
  ]

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Workbook</h2>
          {assetsState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{assets.length} asset</p>
          )}
        </div>
        <Button variant="primary" size="sm" onClick={() => setUploadOpen(true)}>
          + Upload Asset
        </Button>
      </div>

      <div className={styles.filterBar}>
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            type="text"
            placeholder="Cari asset…"
            value={searchInput}
            onChange={e => handleSearchChange(e.target.value)}
          />
        </div>
        <Select options={ASSET_TYPE_OPTIONS} value={assetType} onChange={e => setAssetType(e.target.value)} />
        <Select options={STATUS_OPTIONS} value={status} onChange={e => setStatus(e.target.value)} />
        <Select options={MODULE_OPTIONS} value={relatedModule} onChange={e => setRelatedModule(e.target.value)} />
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>Hapus filter</Button>
        )}
      </div>

      {assetsState.status === 'loading' && (
        <div>{Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} cols={5} />)}</div>
      )}

      {assetsState.status === 'error' && (
        <ErrorState message={assetsState.message} onRetry={reload} />
      )}

      {assetsState.status === 'ok' && (
        <Table
          columns={columns}
          rows={assets}
          rowKey={r => r.id}
          onRowClick={row => navigate(`/app/worknowledge/${row.id}`)}
          emptyState={
            hasFilters ? (
              <EmptyState
                title="Tidak ada asset yang cocok"
                description="Coba ubah atau hapus filter."
                action={<Button variant="secondary" size="sm" onClick={clearFilters}>Hapus filter</Button>}
              />
            ) : (
              <EmptyState
                title="Belum ada asset"
                description="Upload file atau dokumen pertama Anda."
                action={<Button variant="primary" size="sm" onClick={() => setUploadOpen(true)}>Upload Asset</Button>}
              />
            )
          }
        />
      )}

      <Drawer open={uploadOpen} title="Upload Asset Baru" onClose={() => setUploadOpen(false)} width="500px">
        <form className={styles.form} onSubmit={handleUpload}>
          <div className={styles.formField}>
            <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Judul</label>
            <Input value={uploadForm.title} onChange={e => setField('title', e.target.value)} placeholder="Judul asset" />
          </div>

          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label className={styles.formLabel}>Tipe</label>
              <Select
                options={ASSET_TYPE_OPTIONS.filter(o => o.value !== '')}
                value={uploadForm.asset_type}
                onChange={e => setField('asset_type', e.target.value)}
              />
            </div>
            <div className={styles.formField}>
              <label className={styles.formLabel}>Status</label>
              <Select
                options={STATUS_OPTIONS.filter(o => o.value !== '')}
                value={uploadForm.status}
                onChange={e => setField('status', e.target.value)}
              />
            </div>
          </div>

          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label className={styles.formLabel}>Kategori</label>
              <Input value={uploadForm.category} onChange={e => setField('category', e.target.value)} placeholder="Kategori (opsional)" />
            </div>
            <div className={styles.formField}>
              <label className={styles.formLabel}>Modul terkait</label>
              <Select
                options={MODULE_OPTIONS}
                value={uploadForm.related_module}
                onChange={e => setField('related_module', e.target.value)}
              />
            </div>
          </div>

          <div className={styles.formField}>
            <label className={styles.formLabel}>Tags</label>
            <Input value={uploadForm.tags} onChange={e => setField('tags', e.target.value)} placeholder="tag1, tag2 (opsional)" />
          </div>

          <div className={styles.formField}>
            <label className={styles.formLabel}>Deskripsi</label>
            <textarea
              className={styles.textArea}
              value={uploadForm.description}
              onChange={e => setField('description', e.target.value)}
              placeholder="Deskripsi singkat (opsional)"
              rows={3}
            />
          </div>

          <div className={styles.formField}>
            <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>File</label>
            <input ref={fileRef} type="file" className={styles.fileInput} />
          </div>

          {uploadError && <p className={styles.formError}>{uploadError}</p>}

          <div className={styles.formActions}>
            <Button type="button" variant="secondary" onClick={() => setUploadOpen(false)} disabled={uploading}>Batal</Button>
            <Button type="submit" variant="primary" disabled={uploading}>
              {uploading ? 'Mengunggah…' : 'Upload'}
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  )
}
