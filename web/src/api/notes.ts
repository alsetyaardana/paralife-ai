import { apiDelete, apiGet, apiPost, apiPut } from './client'

export interface NoteCategory {
  id: number
  name: string
  color: string
}

export interface NoteAttachment {
  id: string
  original_name: string
  mime_type: string
  file_size: number
  previewable: boolean
  preview_url: string
  download_url: string
  created_at: string
}

export interface Note {
  id: number
  category_id: number | null
  entry_type: string
  title: string
  slug: string
  content: string
  keywords: string
  status: string
  visibility: string
  note_date: string | null
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface NoteDetail extends Note {
  attachments: NoteAttachment[]
}

export interface NoteIn {
  category_id?: number | null
  entry_type: string
  title: string
  slug?: string
  content: string
  keywords?: string
  status: string
  visibility: string
  note_date: string
}

export interface NotesFilter {
  entry_type?: string
  status?: string
  visibility?: string
  category_id?: number
  q?: string
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
  return parts.length ? '?' + parts.join('&') : ''
}

export const notesApi = {
  list(filter: NotesFilter = {}, signal?: AbortSignal) {
    return apiGet<{ notes: Note[] }>('/api/notes' + buildQuery(filter as Record<string, string | number | undefined>), signal)
  },
  get(id: number, signal?: AbortSignal) {
    return apiGet<NoteDetail>(`/api/notes/${id}`, signal)
  },
  create(payload: NoteIn) {
    return apiPost<Note>('/api/notes', payload)
  },
  update(id: number, payload: NoteIn) {
    return apiPut<Note>(`/api/notes/${id}`, payload)
  },
  delete(id: number) {
    return apiDelete<{ ok: boolean }>(`/api/notes/${id}`)
  },
  publish(id: number) {
    return apiPost<{ ok: boolean }>(`/api/notes/${id}/publish`, {})
  },
  unpublish(id: number) {
    return apiPost<{ ok: boolean }>(`/api/notes/${id}/unpublish`, {})
  },
  // Konversi eksplisit Catatan -> Artikel (entry_type=draft_blog) pada
  // record yang sama. Tidak pernah memanggil webhook/publikasi.
  makeBlog(id: number) {
    return apiPost<Note>(`/api/notes/${id}/make-blog`, {})
  },
  preview(id: number, signal?: AbortSignal) {
    return apiGet<{ id: number; title: string; content_html: string }>(`/api/notes/${id}/preview`, signal)
  },
  listCategories(signal?: AbortSignal) {
    return apiGet<{ note_categories: NoteCategory[] }>('/api/bootstrap', signal)
      .then(d => ({ note_categories: d.note_categories }))
  },
  createCategory(payload: { name: string; color: string }) {
    return apiPost<NoteCategory>('/api/note-categories', payload)
  },
}
