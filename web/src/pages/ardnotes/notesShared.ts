// Shared Notes-vs-Blog classification for the Ardnotes module.
//
// Notes and Blog share one backend entity (Note); `entry_type` decides the
// workflow. Notes are internal ("saya ingin menyimpan dan mengingat ini"),
// Blog is publication-oriented ("saya ingin orang lain membaca ini").
// Mirrors NOTE_ENTRY_TYPES / BLOG_ENTRY_TYPES in backend/app/core/schemas.py.

export type ContentMode = 'notes' | 'blog'

export const NOTE_ENTRY_TYPES = new Set(['diary', 'journal', 'insight', 'technical'])
export const BLOG_ENTRY_TYPES = new Set(['draft_blog', 'public_blog'])

export function contentModeOf(entryType: string): ContentMode {
  return BLOG_ENTRY_TYPES.has(entryType) ? 'blog' : 'notes'
}

export const ENTRY_TYPE_LABELS: Record<string, string> = {
  diary: 'Diari',
  journal: 'Jurnal',
  insight: 'Insight',
  technical: 'Teknis',
  draft_blog: 'Blog Draft',
  public_blog: 'Blog Publik',
}

export function entryTypeLabel(t: string): string {
  return ENTRY_TYPE_LABELS[t] ?? t
}

export function listPath(mode: ContentMode): string {
  return `/app/ardnotes/${mode}`
}

export function newPath(mode: ContentMode): string {
  return `/app/ardnotes/${mode}/new`
}

export function detailPath(mode: ContentMode, id: number): string {
  return `/app/ardnotes/${mode}/${id}`
}

interface ModeCopy {
  listTitle: string
  itemLabel: string
  createLabel: string
  newTitle: string
  emptyTitle: string
  emptyDescription: string
}

export const MODE_COPY: Record<ContentMode, ModeCopy> = {
  notes: {
    listTitle: 'Notes',
    itemLabel: 'catatan',
    createLabel: 'Tambah Catatan',
    newTitle: 'Tulis Catatan Baru',
    emptyTitle: 'Belum ada catatan',
    emptyDescription: 'Simpan ide, referensi, atau dokumentasi pribadi di sini.',
  },
  blog: {
    listTitle: 'Blog',
    itemLabel: 'artikel',
    createLabel: 'Tambah Artikel',
    newTitle: 'Tulis Artikel Baru',
    emptyTitle: 'Belum ada artikel',
    emptyDescription: 'Mulai draft tulisan yang ingin dipublikasikan.',
  },
}
