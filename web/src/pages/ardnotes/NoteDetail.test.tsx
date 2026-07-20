import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { NoteDetail } from './NoteDetail'
import { ToastProvider } from '../../components/Toast/Toast'
import { notesApi, type NoteDetail as NoteDetailType } from '../../api/notes'

vi.mock('../../api/notes', async () => {
  const actual = await vi.importActual<typeof import('../../api/notes')>('../../api/notes')
  return {
    ...actual,
    notesApi: { ...actual.notesApi, get: vi.fn(), listCategories: vi.fn() },
  }
})

const publishedNote: NoteDetailType = {
  id: 1, category_id: null, entry_type: 'public_blog', title: 'Launch post', slug: 'launch-post',
  content: 'Hello world', keywords: '', status: 'published', visibility: 'public',
  note_date: '2026-07-10', published_at: '2026-07-11T00:00:00', created_at: '', updated_at: '',
  attachments: [],
}

function renderDetail() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/app/ardnotes/1']}>
        <Routes>
          <Route path="/app/ardnotes/:noteId" element={<NoteDetail />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  )
}

describe('NoteDetail dead public link removal', () => {
  it('does not render a link to the removed /notes/{slug} public route', async () => {
    vi.mocked(notesApi.get).mockResolvedValue(publishedNote)
    vi.mocked(notesApi.listCategories).mockResolvedValue({ note_categories: [] })
    renderDetail()

    await waitFor(() => expect(screen.getByText('Launch post')).toBeInTheDocument())
    expect(screen.queryByRole('link', { name: /lihat publik/i })).not.toBeInTheDocument()
    expect(screen.queryByText(`/notes/${publishedNote.slug}`)).not.toBeInTheDocument()
    expect(document.querySelector(`a[href="/notes/${publishedNote.slug}"]`)).toBeNull()
  })

  it('still shows the published_at status without a link', async () => {
    vi.mocked(notesApi.get).mockResolvedValue(publishedNote)
    vi.mocked(notesApi.listCategories).mockResolvedValue({ note_categories: [] })
    renderDetail()

    expect(await screen.findByText(/Dipublikasikan:/)).toBeInTheDocument()
  })
})
