import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useApiData } from '../../hooks/useApiData'
import { notesApi } from '../../api/notes'
import type { NoteDetail as NoteDetailType } from '../../api/notes'
import { Button } from '../../components/Button/Button'
import { Badge } from '../../components/Badge/Badge'
import { Drawer } from '../../components/Drawer/Drawer'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import { useToast } from '../../components/Toast/Toast'
import { fmtDate } from '../domainUtils'
import { NoteForm } from './NoteForm'
import styles from './ardnotes.module.css'

function statusColor(status: string): 'default' | 'success' | 'info' | 'warning' | 'danger' {
  if (status === 'published') return 'success'
  if (status === 'ready') return 'info'
  if (status === 'archived') return 'warning'
  return 'default'
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function NoteDetail() {
  const { noteId } = useParams<{ noteId: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [editOpen, setEditOpen] = useState(false)
  const [previewHtml, setPreviewHtml] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [publishing, setPublishing] = useState(false)

  const [noteState, reload] = useApiData(
    (sig) => notesApi.get(Number(noteId), sig),
    [noteId, rev],
  )

  const [bootstrapState] = useApiData(
    (sig) => notesApi.listCategories(sig),
    [],
  )

  const note: NoteDetailType | null = noteState.status === 'ok' ? noteState.data : null
  const categories = bootstrapState.status === 'ok' ? bootstrapState.data.note_categories : []
  const isBlog = note?.entry_type === 'draft_blog' || note?.entry_type === 'public_blog'

  async function handleDelete() {
    if (!note) return
    if (!window.confirm(`Hapus catatan "${note.title}"? Tindakan ini tidak dapat dibatalkan.`)) return
    try {
      await notesApi.delete(note.id)
      showToast('Catatan dihapus', 'success')
      navigate('/app/ardnotes')
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus catatan', 'error')
    }
  }

  async function handlePreview() {
    if (!note) return
    setPreviewLoading(true)
    try {
      const result = await notesApi.preview(note.id)
      setPreviewHtml(result.content_html)
    } catch {
      showToast('Gagal memuat preview', 'error')
    } finally {
      setPreviewLoading(false)
    }
  }

  async function handlePublish() {
    if (!note) return
    setPublishing(true)
    try {
      await notesApi.publish(note.id)
      showToast('Catatan berhasil dipublikasikan', 'success')
      setRev(r => r + 1)
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mempublikasikan catatan', 'error')
    } finally {
      setPublishing(false)
    }
  }

  async function handleUnpublish() {
    if (!note) return
    setPublishing(true)
    try {
      await notesApi.unpublish(note.id)
      showToast('Catatan berhasil di-unpublish', 'success')
      setRev(r => r + 1)
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal unpublish catatan', 'error')
    } finally {
      setPublishing(false)
    }
  }

  if (noteState.status === 'loading') {
    return <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={3} />)}</div>
  }

  if (noteState.status === 'error') {
    return <ErrorState message={noteState.message} onRetry={reload} />
  }

  if (!note) return null

  return (
    <div className={styles.detailWrap}>
      <a href="/app/ardnotes" onClick={e => { e.preventDefault(); navigate('/app/ardnotes') }} className={styles.backLink}>
        ← Kembali ke daftar
      </a>

      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>{note.title}</h2>
          <p className={styles.pageSubtitle}>{fmtDate(note.note_date)}</p>
        </div>
        <div className={styles.actionBar}>
          <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>Edit</Button>
          {isBlog && note.status !== 'published' && (
            <Button variant="primary" size="sm" onClick={handlePublish} disabled={publishing}>
              {publishing ? 'Memproses…' : 'Publikasikan'}
            </Button>
          )}
          {isBlog && note.status === 'published' && (
            <Button variant="secondary" size="sm" onClick={handleUnpublish} disabled={publishing}>
              {publishing ? 'Memproses…' : 'Unpublish'}
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={handlePreview}
            disabled={previewLoading}
          >
            {previewLoading ? 'Memuat…' : 'Preview'}
          </Button>
          <Button variant="danger" size="sm" onClick={handleDelete}>Hapus</Button>
        </div>
      </div>

      <div className={styles.detailMeta}>
        <Badge color={statusColor(note.status)}>{note.status}</Badge>
        <Badge color={note.visibility === 'public' ? 'success' : 'default'}>{note.visibility}</Badge>
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {note.entry_type}
        </span>
        {note.keywords && (
          <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
            {note.keywords}
          </span>
        )}
        {note.published_at && (
          <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
            Dipublikasikan: {fmtDate(note.published_at)}
          </span>
        )}
        {note.visibility === 'public' && note.slug && (
          <a
            href={`/notes/${note.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontSize: 'var(--font-size-sm)' }}
          >
            Lihat publik ↗
          </a>
        )}
      </div>

      {previewHtml !== null ? (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
            <p className={styles.sectionTitle}>Preview</p>
            <Button variant="ghost" size="sm" onClick={() => setPreviewHtml(null)}>Tutup Preview</Button>
          </div>
          <div className={styles.contentBlock}>
            <div
              className={styles.contentHtml}
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          </div>
        </div>
      ) : (
        <div className={styles.contentBlock}>
          <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'monospace', fontSize: 'var(--font-size-sm)', color: 'var(--color-text)' }}>
            {note.content || <span style={{ color: 'var(--color-text-muted)' }}>Tidak ada konten</span>}
          </pre>
        </div>
      )}

      {note.attachments.length > 0 && (
        <div>
          <p className={styles.sectionTitle}>Lampiran ({note.attachments.length})</p>
          <div className={styles.attachmentList}>
            {note.attachments.map(a => (
              <div key={a.id} className={styles.attachmentItem}>
                <span className={styles.attachmentName}>{a.original_name}</span>
                <span className={styles.attachmentSize}>{fmtSize(a.file_size)}</span>
                {a.previewable && (
                  <a href={a.preview_url} target="_blank" rel="noopener noreferrer">
                    <Button variant="ghost" size="sm">Preview</Button>
                  </a>
                )}
                <a href={a.download_url} download>
                  <Button variant="ghost" size="sm">Unduh</Button>
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      <Drawer open={editOpen} title="Edit Catatan" onClose={() => setEditOpen(false)} width="720px">
        <NoteForm
          categories={categories}
          initial={note}
          onSuccess={() => {
            setEditOpen(false)
            showToast('Catatan berhasil diperbarui', 'success')
            setRev(r => r + 1)
          }}
          onCancel={() => setEditOpen(false)}
        />
      </Drawer>
    </div>
  )
}
