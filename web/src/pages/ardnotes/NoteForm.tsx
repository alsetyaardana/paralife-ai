import { useState } from 'react'
import { notesApi } from '../../api/notes'
import type { Note, NoteIn } from '../../api/notes'
import { Input } from '../../components/Input/Input'
import { Select } from '../../components/Select/Select'
import { Button } from '../../components/Button/Button'
import { today } from '../domainUtils'
import styles from './ardnotes.module.css'

interface NoteCategory {
  id: number
  name: string
  color: string
}

const ENTRY_TYPE_OPTIONS = [
  { value: 'journal', label: 'Jurnal' },
  { value: 'draft_blog', label: 'Blog Draft' },
  { value: 'public_blog', label: 'Blog Publik' },
  { value: 'reference', label: 'Referensi' },
  { value: 'other', label: 'Lainnya' },
]

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'ready', label: 'Siap' },
  { value: 'archived', label: 'Diarsipkan' },
]

const VISIBILITY_OPTIONS = [
  { value: 'internal', label: 'Internal' },
  { value: 'public', label: 'Publik' },
]

interface Props {
  categories: NoteCategory[]
  initial?: Note
  onSuccess: (note: Note) => void
  onCancel: () => void
}

interface FormState {
  category_id: string
  entry_type: string
  title: string
  slug: string
  keywords: string
  status: string
  visibility: string
  note_date: string
  content: string
}

export function NoteForm({ categories, initial, onSuccess, onCancel }: Props) {
  const isEdit = !!initial

  const [form, setForm] = useState<FormState>({
    category_id: initial?.category_id != null ? String(initial.category_id) : '',
    entry_type: initial?.entry_type ?? 'journal',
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

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(prev => ({ ...prev, [k]: v }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) { setError('Judul wajib diisi'); return }
    if (!form.note_date) { setError('Tanggal wajib diisi'); return }
    setSubmitting(true)
    setError('')
    try {
      const payload: NoteIn = {
        category_id: form.category_id ? Number(form.category_id) : null,
        entry_type: form.entry_type,
        title: form.title.trim(),
        slug: form.slug.trim(),
        content: form.content,
        keywords: form.keywords,
        status: form.status,
        visibility: form.visibility,
        note_date: form.note_date,
      }
      const saved = isEdit
        ? await notesApi.update(initial!.id, payload)
        : await notesApi.create(payload)
      onSuccess(saved)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan catatan')
    } finally {
      setSubmitting(false)
    }
  }

  const categoryOptions = [
    { value: '', label: 'Tanpa kategori' },
    ...categories.map(c => ({ value: String(c.id), label: c.name })),
  ]

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <div className={styles.formField}>
        <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Judul</label>
        <Input
          value={form.title}
          onChange={e => set('title', e.target.value)}
          placeholder="Judul catatan"
        />
      </div>

      <div className={styles.formRow}>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Tipe</label>
          <Select options={ENTRY_TYPE_OPTIONS} value={form.entry_type} onChange={e => set('entry_type', e.target.value)} />
        </div>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Kategori</label>
          <Select options={categoryOptions} value={form.category_id} onChange={e => set('category_id', e.target.value)} />
        </div>
      </div>

      <div className={styles.formRow}>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Status</label>
          <Select options={STATUS_OPTIONS} value={form.status} onChange={e => set('status', e.target.value)} />
        </div>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Visibilitas</label>
          <Select options={VISIBILITY_OPTIONS} value={form.visibility} onChange={e => set('visibility', e.target.value)} />
        </div>
      </div>

      <div className={styles.formRow}>
        <div className={styles.formField}>
          <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Tanggal</label>
          <Input type="date" value={form.note_date} onChange={e => set('note_date', e.target.value)} />
        </div>
        <div className={styles.formField}>
          <label className={styles.formLabel}>Slug</label>
          <Input value={form.slug} onChange={e => set('slug', e.target.value)} placeholder="url-slug (opsional)" />
        </div>
      </div>

      <div className={styles.formField}>
        <label className={styles.formLabel}>Keywords</label>
        <Input value={form.keywords} onChange={e => set('keywords', e.target.value)} placeholder="kata kunci, dipisah koma" />
      </div>

      <div className={styles.formField}>
        <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Konten (Markdown)</label>
        <textarea
          className={styles.textArea}
          value={form.content}
          onChange={e => set('content', e.target.value)}
          placeholder="Tulis konten dalam format Markdown…"
          rows={18}
        />
      </div>

      {error && <p className={styles.formError}>{error}</p>}

      <div className={styles.formActions}>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Batal</Button>
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? 'Menyimpan…' : isEdit ? 'Simpan Perubahan' : 'Simpan Catatan'}
        </Button>
      </div>
    </form>
  )
}
