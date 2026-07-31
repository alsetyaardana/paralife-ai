import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NoteForm } from './NoteForm'
import { notesApi, type Note } from '../../api/notes'

vi.mock('../../api/notes', async () => {
  const actual = await vi.importActual<typeof import('../../api/notes')>('../../api/notes')
  return {
    ...actual,
    notesApi: { ...actual.notesApi, create: vi.fn(), update: vi.fn() },
  }
})

const legacyDiary: Note = {
  id: 7, category_id: null, entry_type: 'diary', title: 'Old diary', slug: 'old-diary',
  content: 'private', keywords: '', status: 'draft', visibility: 'internal',
  note_date: '2026-07-01', published_at: null, created_at: '', updated_at: '',
}

describe('NoteForm (mode="notes")', () => {
  beforeEach(() => vi.clearAllMocks())

  it('hides slug, status, and visibility controls entirely', () => {
    render(<NoteForm mode="notes" categories={[]} onSuccess={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.queryByText('Slug')).not.toBeInTheDocument()
    expect(screen.queryByText('Status Editorial')).not.toBeInTheDocument()
    expect(screen.queryByText('Visibilitas')).not.toBeInTheDocument()
    expect(screen.queryByText(/dipublikasikan ke situs publik/i)).not.toBeInTheDocument()
  })

  it('creates a new Catatan with entry_type=journal and a hardcoded status=ready', async () => {
    vi.mocked(notesApi.create).mockResolvedValue({ ...legacyDiary, id: 9, entry_type: 'journal', status: 'ready' })
    const user = userEvent.setup()
    render(<NoteForm mode="notes" categories={[]} onSuccess={vi.fn()} onCancel={vi.fn()} />)
    await user.type(screen.getByPlaceholderText('Judul catatan'), 'Ide baru')
    await user.click(screen.getByRole('button', { name: 'Simpan Catatan' }))
    await waitFor(() => expect(notesApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ entry_type: 'journal', status: 'ready', visibility: 'internal' }),
    ))
  })

  it('preserves a legacy entry_type (diary) and its existing status on edit instead of forcing journal/ready', async () => {
    vi.mocked(notesApi.update).mockResolvedValue(legacyDiary)
    const user = userEvent.setup()
    render(<NoteForm mode="notes" categories={[]} initial={legacyDiary} onSuccess={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText(/Tipe catatan: Diari/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    await waitFor(() => expect(notesApi.update).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ entry_type: 'diary', slug: 'old-diary', status: 'draft', visibility: 'internal' }),
    ))
  })

  it('does not downgrade a non-draft status (e.g. archived) on edit since the field is hidden', async () => {
    const archivedNote: Note = { ...legacyDiary, id: 11, status: 'archived' }
    vi.mocked(notesApi.update).mockResolvedValue(archivedNote)
    const user = userEvent.setup()
    render(<NoteForm mode="notes" categories={[]} initial={archivedNote} onSuccess={vi.fn()} onCancel={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: 'Simpan Perubahan' }))
    await waitFor(() => expect(notesApi.update).toHaveBeenCalledWith(
      11,
      expect.objectContaining({ status: 'archived' }),
    ))
  })
})

describe('NoteForm (mode="blog")', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows the editorial fields (slug, status, visibility) and publication wording', () => {
    render(<NoteForm mode="blog" categories={[]} onSuccess={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByText('Slug')).toBeInTheDocument()
    expect(screen.getByText('Status Editorial')).toBeInTheDocument()
    expect(screen.getByText('Visibilitas')).toBeInTheDocument()
    expect(screen.getByText(/tidak otomatis mempublikasikan/i)).toBeInTheDocument()
  })

  it('creates a new Artikel with entry_type=draft_blog', async () => {
    vi.mocked(notesApi.create).mockResolvedValue({ ...legacyDiary, id: 10, entry_type: 'draft_blog' })
    const user = userEvent.setup()
    render(<NoteForm mode="blog" categories={[]} onSuccess={vi.fn()} onCancel={vi.fn()} />)
    await user.type(screen.getByPlaceholderText('Judul artikel'), 'Artikel baru')
    await user.click(screen.getByRole('button', { name: 'Simpan Artikel' }))
    await waitFor(() => expect(notesApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ entry_type: 'draft_blog' }),
    ))
  })

  it('never offers an entry_type selector (no public_blog creation path)', () => {
    render(<NoteForm mode="blog" categories={[]} onSuccess={vi.fn()} onCancel={vi.fn()} />)
    const optionValues = screen.getAllByRole('option').map(o => (o as HTMLOptionElement).value)
    expect(optionValues).not.toContain('public_blog')
    expect(optionValues).not.toContain('draft_blog')
    expect(optionValues).not.toContain('journal')
  })
})
