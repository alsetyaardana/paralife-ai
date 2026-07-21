import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NoteDetail } from './NoteDetail'
import { ToastProvider } from '../../components/Toast/Toast'
import { notesApi, type NoteDetail as NoteDetailType } from '../../api/notes'
import { attachmentsApi } from '../../api/attachments'

vi.mock('../../api/notes', async () => {
  const actual = await vi.importActual<typeof import('../../api/notes')>('../../api/notes')
  return {
    ...actual,
    notesApi: {
      ...actual.notesApi,
      get: vi.fn(), listCategories: vi.fn(), publish: vi.fn(), unpublish: vi.fn(), makeBlog: vi.fn(),
    },
  }
})

vi.mock('../../api/attachments', () => ({
  attachmentsApi: { list: vi.fn(), upload: vi.fn(), delete: vi.fn() },
}))

const publishedBlog: NoteDetailType = {
  id: 1, category_id: null, entry_type: 'public_blog', title: 'Launch post', slug: 'launch-post',
  content: 'Hello world', keywords: '', status: 'published', visibility: 'public',
  note_date: '2026-07-10', published_at: '2026-07-11T00:00:00', created_at: '', updated_at: '',
  attachments: [],
}

const journalNote: NoteDetailType = {
  ...publishedBlog,
  id: 2, entry_type: 'journal', title: 'Private idea', slug: 'private-idea',
  status: 'draft', visibility: 'internal', published_at: null,
}

function renderDetail(initialEntry: string) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/app/ardnotes/notes/:noteId" element={<NoteDetail mode="notes" />} />
          <Route path="/app/ardnotes/blog/:noteId" element={<NoteDetail mode="blog" />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(notesApi.listCategories).mockResolvedValue({ note_categories: [] })
  vi.mocked(attachmentsApi.list).mockResolvedValue([])
})

describe('NoteDetail dead public link removal', () => {
  it('does not render a link to the removed /notes/{slug} public route', async () => {
    vi.mocked(notesApi.get).mockResolvedValue(publishedBlog)
    renderDetail('/app/ardnotes/blog/1')

    await waitFor(() => expect(screen.getByText('Launch post')).toBeInTheDocument())
    expect(screen.queryByRole('link', { name: /lihat publik/i })).not.toBeInTheDocument()
    expect(screen.queryByText(`/notes/${publishedBlog.slug}`)).not.toBeInTheDocument()
    expect(document.querySelector(`a[href="/notes/${publishedBlog.slug}"]`)).toBeNull()
  })

  it('still shows the published_at status without a link', async () => {
    vi.mocked(notesApi.get).mockResolvedValue(publishedBlog)
    renderDetail('/app/ardnotes/blog/1')

    expect(await screen.findByText(/Dipublikasikan:/)).toBeInTheDocument()
  })
})

describe('NoteDetail published_at formatting', () => {
  it('formats a valid full ISO datetime without "Invalid Date"', async () => {
    vi.mocked(notesApi.get).mockResolvedValue(publishedBlog) // published_at: '2026-07-11T00:00:00'
    renderDetail('/app/ardnotes/blog/1')

    const line = await screen.findByText(/Dipublikasikan:/)
    expect(line.textContent).toContain('11 Jul 2026')
    expect(line.textContent).not.toContain('Invalid Date')
  })

  it('shows a clear fallback instead of a blank/broken line when published_at is null', async () => {
    vi.mocked(notesApi.get).mockResolvedValue({ ...publishedBlog, entry_type: 'draft_blog', published_at: null })
    renderDetail('/app/ardnotes/blog/1')

    expect(await screen.findByText('Belum dipublikasikan')).toBeInTheDocument()
    expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument()
  })

  it('never renders "Invalid Date" for a malformed published_at value', async () => {
    vi.mocked(notesApi.get).mockResolvedValue({ ...publishedBlog, published_at: 'not-a-real-timestamp' })
    renderDetail('/app/ardnotes/blog/1')

    await screen.findByText('Launch post')
    expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument()
  })

  it('does not mutate published_at or publishing state while rendering', async () => {
    vi.mocked(notesApi.get).mockResolvedValue(publishedBlog)
    renderDetail('/app/ardnotes/blog/1')

    await screen.findByText(/Dipublikasikan:/)
    expect(notesApi.publish).not.toHaveBeenCalled()
    expect(notesApi.unpublish).not.toHaveBeenCalled()
  })
})

describe('NoteDetail workflow separation', () => {
  it('never renders publish controls on a Note, but offers Jadikan Artikel', async () => {
    vi.mocked(notesApi.get).mockResolvedValue(journalNote)
    renderDetail('/app/ardnotes/notes/2')

    await screen.findByText('Private idea')
    expect(screen.queryByRole('button', { name: /^Publikasikan$/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Unpublish$/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Jadikan Artikel' })).toBeInTheDocument()
  })

  it('shows publish controls only on Blog, without Jadikan Artikel', async () => {
    vi.mocked(notesApi.get).mockResolvedValue({ ...publishedBlog, entry_type: 'draft_blog', status: 'draft', visibility: 'internal', published_at: null })
    renderDetail('/app/ardnotes/blog/1')

    await screen.findByText('Launch post')
    expect(screen.getByRole('button', { name: 'Publikasikan' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Jadikan Artikel' })).not.toBeInTheDocument()
  })

  it('redirects a Note opened via a /blog/ URL to its canonical Notes route', async () => {
    vi.mocked(notesApi.get).mockResolvedValue(journalNote)
    renderDetail('/app/ardnotes/blog/2')

    await screen.findByText('Private idea')
    // Rendered via the notes-mode route after canonical redirect: publish
    // controls must not exist even though the entry URL said /blog/.
    expect(screen.queryByRole('button', { name: /^Publikasikan$/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Jadikan Artikel' })).toBeInTheDocument()
  })

  it('converts a Note via Jadikan Artikel after confirmation, without publishing', async () => {
    vi.mocked(notesApi.get).mockResolvedValue(journalNote)
    vi.mocked(notesApi.makeBlog).mockResolvedValue({ ...journalNote, entry_type: 'draft_blog' })
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const user = userEvent.setup()
    renderDetail('/app/ardnotes/notes/2')

    await screen.findByText('Private idea')
    await user.click(screen.getByRole('button', { name: 'Jadikan Artikel' }))
    expect(confirmSpy).toHaveBeenCalled()
    await waitFor(() => expect(notesApi.makeBlog).toHaveBeenCalledWith(2))
    expect(notesApi.publish).not.toHaveBeenCalled()
    confirmSpy.mockRestore()
  })

  it('does not convert when the confirmation is cancelled', async () => {
    vi.mocked(notesApi.get).mockResolvedValue(journalNote)
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const user = userEvent.setup()
    renderDetail('/app/ardnotes/notes/2')

    await screen.findByText('Private idea')
    await user.click(screen.getByRole('button', { name: 'Jadikan Artikel' }))
    expect(notesApi.makeBlog).not.toHaveBeenCalled()
    confirmSpy.mockRestore()
  })
})
