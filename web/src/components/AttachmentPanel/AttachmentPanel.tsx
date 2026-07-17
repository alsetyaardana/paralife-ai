import { useRef, useState } from 'react'
import { Download, Eye, Paperclip, Trash2, Upload } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import { attachmentsApi } from '../../api/attachments'
import type { Attachment, AttachmentEntityType } from '../../api/attachments'
import { Button } from '../Button/Button'
import { ErrorState } from '../ErrorState/ErrorState'
import { EmptyState } from '../EmptyState/EmptyState'
import { SkeletonRow } from '../Skeleton/Skeleton'
import { useToast } from '../Toast/Toast'
import { fmtDate } from '../../pages/domainUtils'
import styles from './AttachmentPanel.module.css'

interface AttachmentPanelProps {
  entityType: AttachmentEntityType
  entityId: number
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function fmtExt(originalName: string): string {
  const parts = originalName.split('.')
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : ''
}

export function AttachmentPanel({ entityType, entityId }: AttachmentPanelProps) {
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const [state, reload] = useApiData(
    (sig) => attachmentsApi.list(entityType, entityId, sig),
    [entityType, entityId, rev],
  )

  async function handleUpload() {
    const file = fileRef.current?.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      await attachmentsApi.upload(entityType, entityId, file)
      showToast('File berhasil diunggah', 'success')
      setRev(r => r + 1)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal mengunggah file'
      showToast(message, 'error')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleDelete(attachment: Attachment) {
    setDeletingId(attachment.id)
    try {
      await attachmentsApi.delete(attachment.id)
      showToast('Lampiran berhasil dihapus', 'success')
      setRev(r => r + 1)
    } catch {
      showToast('Gagal menghapus lampiran', 'error')
    } finally {
      setDeletingId(null)
      setConfirmingDeleteId(null)
    }
  }

  const attachments = state.status === 'ok' ? state.data : []

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <h3 className={styles.title}>Lampiran{state.status === 'ok' ? ` (${attachments.length})` : ''}</h3>
        <div>
          <input
            ref={fileRef}
            type="file"
            className={styles.fileInput}
            onChange={handleUpload}
            disabled={uploading}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={13} /> {uploading ? 'Mengunggah…' : 'Upload File'}
          </Button>
        </div>
      </div>

      {state.status === 'loading' && (
        <div>{Array.from({ length: 2 }).map((_, i) => <SkeletonRow key={i} cols={3} />)}</div>
      )}

      {state.status === 'error' && (
        <ErrorState message={state.message} onRetry={reload} />
      )}

      {state.status === 'ok' && attachments.length === 0 && (
        <EmptyState
          icon={<Paperclip size={22} />}
          title="Belum ada lampiran"
          description="Upload file pendukung untuk item ini."
        />
      )}

      {state.status === 'ok' && attachments.length > 0 && (
        <div className={styles.list}>
          {attachments.map(a => (
            <div key={a.id} className={styles.row}>
              <div className={styles.info}>
                <span className={styles.name}>{a.original_name}</span>
                <span className={styles.meta}>
                  {fmtExt(a.original_name)} · {fmtSize(a.file_size)} · {fmtDate(a.created_at.slice(0, 10))}
                </span>
                {!a.previewable && (
                  <span className={styles.fallbackNote}>Preview tidak tersedia. Unduh untuk melihat.</span>
                )}
              </div>
              <div className={styles.actions}>
                {a.previewable && (
                  <a href={a.preview_url} target="_blank" rel="noopener noreferrer">
                    <Button type="button" variant="ghost" size="sm"><Eye size={13} /> Preview</Button>
                  </a>
                )}
                <a href={a.download_url} download={a.original_name}>
                  <Button type="button" variant="ghost" size="sm"><Download size={13} /> Unduh</Button>
                </a>
                {confirmingDeleteId === a.id ? (
                  <div className={styles.deleteConfirm} role="group" aria-label={`Konfirmasi hapus ${a.original_name}`}>
                    <span>Hapus file ini?</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={deletingId === a.id}
                      onClick={() => setConfirmingDeleteId(null)}
                    >
                      Batal
                    </Button>
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      disabled={deletingId === a.id}
                      onClick={() => handleDelete(a)}
                    >
                      {deletingId === a.id ? 'Menghapus…' : 'Ya, Hapus'}
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmingDeleteId(a.id)}
                  >
                    <Trash2 size={13} /> Hapus
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
