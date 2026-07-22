import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useApiData } from '../../hooks/useApiData'
import { notesApi } from '../../api/notes'
import type { NoteDetail as NoteDetailType } from '../../api/notes'
import { Button } from '../../components/Button/Button'
import { Badge } from '../../components/Badge/Badge'
import { Drawer } from '../../components/Drawer/Drawer'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import { AttachmentPanel } from '../../components/AttachmentPanel/AttachmentPanel'
import { useToast } from '../../components/Toast/Toast'
import { fmtDate } from '../domainUtils'
import { NoteForm } from './NoteForm'
import {
  type ContentMode, contentModeOf, entryTypeLabel, listPath, detailPath,
} from './notesShared'
import styles from './ardnotes.module.css'
import { usePageTitle } from '../../shell/ShellTitleContext'

function statusColor(status: string): 'default' | 'success' | 'info' | 'warning' | 'danger' {
  if (status === 'published') return 'success'
  if (status === 'ready') return 'info'
  if (status === 'archived') return 'warning'
  return 'default'
}

interface Props {
  mode: ContentMode
}

export function NoteDetail({ mode }: Props) {
  const { noteId } = useParams<{ noteId: string }>()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [editOpen, setEditOpen] = useState(false)
  const [previewHtml, setPreviewHtml] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [converting, setConverting] = useState(false)

  // `mode` is included here deliberately: /notes/:id and /blog/:id share this
  // same component, and React Router does not remount it when the URL moves
  // between the two for the *same* noteId (only the `mode` prop changes) —
  // without `mode` in the deps, this would keep the pre-conversion note in
  // state, make the canonical-mode check below misread it as stale, and
  // bounce straight back to the Notes route right after "Jadikan Artikel"
  // successfully navigated to the Blog route.
  const [noteState, reload] = useApiData(
    (sig) => notesApi.get(Number(noteId), sig),
    [noteId, mode, rev],
  )

  const [bootstrapState] = useApiData(
    (sig) => notesApi.listCategories(sig),
    [],
  )

  const note: NoteDetailType | null = noteState.status === 'ok' ? noteState.data : null
  const categories = bootstrapState.status === 'ok' ? bootstrapState.data.note_categories : []
  const isBlog = mode === 'blog'
  const documentTitle = note?.title?.trim() || (isBlog ? 'Blog' : 'Notes')
  usePageTitle('Ardnotes', undefined, `${documentTitle} — Ardnotes`)

  async function handleDelete() {
    if (!note) return
    const noun = isBlog ? 'artikel' : 'catatan'
    if (!window.confirm(`Hapus ${noun} "${note.title}"? Tindakan ini tidak dapat dibatalkan.`)) return
    try {
      await notesApi.delete(note.id)
      showToast(isBlog ? 'Artikel dihapus' : 'Catatan dihapus', 'success')
      navigate(listPath(mode))
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus', 'error')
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
      showToast('Artikel berhasil dipublikasikan', 'success')
      setRev(r => r + 1)
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mempublikasikan artikel', 'error')
    } finally {
      setPublishing(false)
    }
  }

  async function handleUnpublish() {
    if (!note) return
    setPublishing(true)
    try {
      await notesApi.unpublish(note.id)
      showToast('Artikel berhasil di-unpublish', 'success')
      setRev(r => r + 1)
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal unpublish artikel', 'error')
    } finally {
      setPublishing(false)
    }
  }

  async function handleMakeBlog() {
    if (!note || converting) return
    if (!window.confirm(`Jadikan "${note.title}" sebagai Artikel? Catatan akan pindah ke Blog sebagai draft dan tidak akan dipublikasikan otomatis.`)) return
    setConverting(true)
    try {
      const converted = await notesApi.makeBlog(note.id)
      showToast('Catatan berhasil dijadikan draft Artikel', 'success')
      // Navigate using the mutation response as source of truth, not a
      // subsequent refetch — detailPath('blog', ...) is hardcoded to the
      // known-correct destination regardless of what the destination
      // component's own query later resolves to.
      navigate(detailPath('blog', converted.id), { replace: true })
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menjadikan Artikel', 'error')
      setConverting(false)
    }
  }

  if (noteState.status === 'loading') {
    return <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={3} />)}</div>
  }

  if (noteState.status === 'error') {
    return <ErrorState message={noteState.message} onRetry={reload} />
  }

  if (!note) return null

  // URL section must match the record's workflow — a journal opened via a
  // /blog/ URL (or vice versa) is forwarded to its canonical route so Blog
  // controls can never render on a Note.
  const canonicalMode = contentModeOf(note.entry_type)
  if (canonicalMode !== mode) {
    return <Navigate to={detailPath(canonicalMode, note.id)} replace />
  }

  return (
    <div className={styles.detailWrap}>
      <a href={listPath(mode)} onClick={e => { e.preventDefault(); navigate(listPath(mode)) }} className={styles.backLink}>
        ← Kembali ke daftar
      </a>

      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>{note.title}</h2>
          <p className={styles.pageSubtitle}>{fmtDate(note.note_date)}</p>
        </div>
        <div className={styles.actionBar}>
          <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>Edit</Button>
          {!isBlog && (
            <Button variant="secondary" size="sm" onClick={handleMakeBlog} disabled={converting}>
              {converting ? 'Memproses…' : 'Jadikan Artikel'}
            </Button>
          )}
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
        {isBlog ? (
          <>
            <Badge color={statusColor(note.status)}>{note.status}</Badge>
            <Badge color={note.visibility === 'public' ? 'success' : 'default'}>{note.visibility}</Badge>
          </>
        ) : (
          note.status !== 'draft' && <Badge color={statusColor(note.status)}>{note.status}</Badge>
        )}
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {entryTypeLabel(note.entry_type)}
        </span>
        {note.keywords && (
          <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
            {note.keywords}
          </span>
        )}
        {isBlog && (
          <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
            {note.published_at
              // published_at is a full ISO datetime (e.g. from the backend's
              // dt() serializer); fmtDate expects a plain date, matching the
              // slice(0, 10) convention already used for completed_at
              // elsewhere (WorkspaceItemsPage, ReportPage, SearchPage).
              ? `Dipublikasikan: ${fmtDate(note.published_at.slice(0, 10))}`
              : 'Belum dipublikasikan'}
          </span>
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

      <AttachmentPanel entityType="note" entityId={note.id} />

      <Drawer open={editOpen} title={isBlog ? 'Edit Artikel' : 'Edit Catatan'} onClose={() => setEditOpen(false)} width="720px">
        <NoteForm
          mode={mode}
          categories={categories}
          initial={note}
          onSuccess={() => {
            setEditOpen(false)
            showToast(isBlog ? 'Artikel berhasil diperbarui' : 'Catatan berhasil diperbarui', 'success')
            setRev(r => r + 1)
          }}
          onCancel={() => setEditOpen(false)}
        />
      </Drawer>
    </div>
  )
}
