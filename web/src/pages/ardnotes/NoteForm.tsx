import { useState } from 'react'
import { notesApi } from '../../api/notes'
import type { Note, NoteIn } from '../../api/notes'
import { Input } from '../../components/Input/Input'
import { Select } from '../../components/Select/Select'
import { Button } from '../../components/Button/Button'
import { MarkdownEditor } from '../../components/MarkdownEditor/MarkdownEditor'
import { today } from '../domainUtils'
import { type ContentMode, entryTypeLabel } from './notesShared'
import styles from './ardnotes.module.css'

interface NoteCategory {
  id: number
  name: string
  color: string
}

// Editorial statuses the Blog form lets the user pick directly.
// "published" is managed by the publish/unpublish flow, not the form —
// it is only added (read-only choice) when the record already has it, so
// the Select renders correctly on an already-published article.
const BLOG_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'ready', label: 'Siap' },
  { value: 'archived', label: 'Diarsipkan' },
]

const VISIBILITY_OPTIONS = [
  { value: 'internal', label: 'Internal' },
  { value: 'public', label: 'Publik' },
]

interface Props {
  mode: ContentMode
  categories: NoteCategory[]
  initial?: Note
  onSuccess: (note: Note) => void
  onCancel: () => void
}

interface FormState {
  category_id: string
  title: string
  slug: string
  keywords: string
  status: string
  visibility: string
  note_date: string
  content: string
}

export function NoteForm({ mode, categories, initial, onSuccess, onCancel }: Props) {
  const isEdit = !!initial
  const isBlog = mode === 'blog'

  const [form, setForm] = useState<FormState>({
    category_id: initial?.category_id != null ? String(initial.category_id) : '',
    title: initial?.title ?? '',
    slug: initial?.slug ?? '',
    keywords: initial?.keywords ?? '',
    status: initial?.status ?? 'draft',
    visibility: initial?.visibility ?? 'internal',
    note_date: initial?.note_date ?? today(),
    content: initial?.content ?? '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  // entry_type is never a form field anymore: creation is fixed per
  // workflow (Catatan → journal, Artikel → draft_blog) and edit always
  // preserves the record's existing type, so legacy diary/insight/technical
  // notes stay exactly what they are.
  const entryType = initial?.entry_type ?? (isBlog ? 'draft_blog' : 'journal')

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(prev => ({ ...prev, [k]: v }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (submitting) return
    if (!form.title.trim()) { setError('Judul wajib diisi'); return }
    if (!form.note_date) { setError('Tanggal wajib diisi'); return }
    setSubmitting(true)
    setError('')
    try {
      const payload: NoteIn = {
        category_id: form.category_id ? Number(form.category_id) : null,
        entry_type: entryType,
        title: form.title.trim(),
        // Notes never expose slug/status/visibility — pass the stored values
        // through unchanged so editing a legacy record never silently
        // normalizes its state.
        slug: isBlog ? form.slug.trim() : (initial?.slug ?? ''),
        content: form.content,
        keywords: form.keywords,
        // Notes hide the status control entirely: new notes default to
        // "ready" without asking, while editing an existing note preserves
        // whatever status it already had (never silently downgraded).
        status: isBlog ? form.status : (initial?.status ?? 'ready'),
        visibility: isBlog ? form.visibility : (initial?.visibility ?? 'internal'),
        note_date: form.note_date,
      }
      const saved = isEdit
        ? await notesApi.update(initial!.id, payload)
        : await notesApi.create(payload)
      onSuccess(saved)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : (isBlog ? 'Gagal menyimpan artikel' : 'Gagal menyimpan catatan'))
    } finally {
      setSubmitting(false)
    }
  }

  const categoryOptions = [
    { value: '', label: 'Tanpa kategori' },
    ...categories.map(c => ({ value: String(c.id), label: c.name })),
  ]

  const statusOptions = initial?.status === 'published'
    ? [...BLOG_STATUS_OPTIONS, { value: 'published', label: 'Dipublikasikan' }]
    : BLOG_STATUS_OPTIONS

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      {isBlog && (
        <p className={styles.formHint}>
          Artikel disiapkan untuk dipublikasikan ke situs publik melalui alur publikasi.
          Status lokal di bawah tidak otomatis mempublikasikan.
        </p>
      )}

      <div className={styles.formField}>
        <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Judul</label>
        <Input
          value={form.title}
          onChange={e => set('title', e.target.value)}
          placeholder={isBlog ? 'Judul artikel' : 'Judul catatan'}
        />
      </div>

      <div className={styles.formRow}>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Kategori</label>
          <Select options={categoryOptions} value={form.category_id} onChange={e => set('category_id', e.target.value)} />
        </div>
        <div className={styles.formField}>
          <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Tanggal</label>
          <Input type="date" value={form.note_date} onChange={e => set('note_date', e.target.value)} />
        </div>
      </div>

      {isEdit && !isBlog && (
        <p className={styles.formHint}>Tipe catatan: {entryTypeLabel(entryType)}</p>
      )}

      {isBlog && (
        <>
          <div className={styles.formField}>
            <label className={styles.formLabel}>Slug</label>
            <Input value={form.slug} onChange={e => set('slug', e.target.value)} placeholder="url-slug (opsional, dibuat otomatis dari judul)" />
          </div>
          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label className={styles.formLabel}>Status Editorial</label>
              <Select options={statusOptions} value={form.status} onChange={e => set('status', e.target.value)} />
            </div>
            <div className={styles.formField}>
              <label className={styles.formLabel}>Visibilitas</label>
              <Select options={VISIBILITY_OPTIONS} value={form.visibility} onChange={e => set('visibility', e.target.value)} />
            </div>
          </div>
        </>
      )}

      <div className={styles.formField}>
        <label className={styles.formLabel}>Keywords</label>
        <Input value={form.keywords} onChange={e => set('keywords', e.target.value)} placeholder="kata kunci, dipisah koma" />
      </div>

      <div className={styles.formField}>
        <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Konten (Markdown)</label>
        <MarkdownEditor
          value={form.content}
          onChange={v => set('content', v)}
          textAreaClassName={styles.textArea}
          placeholder="Tulis konten dalam format Markdown…"
          rows={18}
          entityType="note"
          entityId={initial?.id ?? null}
        />
        {!initial && (
          <p className={styles.formHint}>Simpan catatan terlebih dahulu untuk bisa menyisipkan gambar.</p>
        )}
      </div>

      {error && <p className={styles.formError}>{error}</p>}

      <div className={styles.formActions}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Batal</Button>
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting
            ? 'Menyimpan…'
            : isEdit
            ? 'Simpan Perubahan'
            : isBlog ? 'Simpan Artikel' : 'Simpan Catatan'}
        </Button>
      </div>
    </form>
  )
}
