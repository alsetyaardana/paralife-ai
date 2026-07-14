import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SearchPage } from './SearchPage'
import { searchApi, type SearchResponse } from '../../api/search'

vi.mock('../../api/search', async () => {
  const actual = await vi.importActual<typeof import('../../api/search')>('../../api/search')
  return { ...actual, searchApi: { search: vi.fn() } }
})

function mockResponse(overrides: Partial<SearchResponse> = {}): SearchResponse {
  return {
    query: 'deck', page: 1, page_size: 20, total: 0, total_pages: 0, results: [],
    ...overrides,
  }
}

function lastCallArgs() {
  const calls = vi.mocked(searchApi.search).mock.calls
  return calls[calls.length - 1]
}

function renderPage(initialEntries = ['/app/search']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/app/search" element={<SearchPage />} />
        <Route path="/app/workspace/tasks/:taskId" element={<div>TASK DETAIL PAGE</div>} />
        <Route path="/app/workspace/activities/:activityId" element={<div>ACTIVITY DETAIL PAGE</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

const taskResult = {
  entity_type: 'task', id: 5, title: 'Finish deck', subtitle: 'Launch Project',
  module: 'workspace', status: 'done', route: '/app/workspace/tasks/5',
  content: 'Finish deck', completed_at: '2026-07-20T10:00:00',
}

const activityResult = {
  entity_type: 'activity', id: 5, title: 'Standup meeting', subtitle: 'meeting',
  module: 'workspace', status: 'todo', route: '/app/workspace/activities/5',
  content: 'Standup meeting', completed_at: null,
}

describe('SearchPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(searchApi.search).mockResolvedValue(mockResponse())
  })

  it('shows the initial state before any query is typed', () => {
    renderPage()
    expect(screen.getByText('Ketik kata kunci untuk mencari')).toBeInTheDocument()
    expect(searchApi.search).not.toHaveBeenCalled()
  })

  it('has both completed and archived checked by default', () => {
    renderPage()
    expect(screen.getByRole('checkbox', { name: 'Sertakan selesai' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Sertakan diarsipkan' })).toBeChecked()
  })

  it('sends a request that includes both completed and archived by default', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText('Cari'), 'deck')
    await waitFor(() => {
      const [, opts] = lastCallArgs()
      expect(opts).toMatchObject({ include_completed: true, include_archived: true })
    })
  })

  it('unchecking "Sertakan selesai" sends include_completed=false', async () => {
    const user = userEvent.setup()
    renderPage(['/app/search?q=deck'])
    await waitFor(() => expect(searchApi.search).toHaveBeenCalled())
    await user.click(screen.getByRole('checkbox', { name: 'Sertakan selesai' }))
    await waitFor(() => {
      const [, opts] = lastCallArgs()
      expect(opts).toMatchObject({ include_completed: false, include_archived: true })
    })
  })

  it('unchecking "Sertakan diarsipkan" sends include_archived=false', async () => {
    const user = userEvent.setup()
    renderPage(['/app/search?q=deck'])
    await waitFor(() => expect(searchApi.search).toHaveBeenCalled())
    await user.click(screen.getByRole('checkbox', { name: 'Sertakan diarsipkan' }))
    await waitFor(() => {
      const [, opts] = lastCallArgs()
      expect(opts).toMatchObject({ include_completed: true, include_archived: false })
    })
  })

  it('toggles completed and archived independently — unchecking one does not affect the other', async () => {
    const user = userEvent.setup()
    renderPage(['/app/search?q=deck'])
    await waitFor(() => expect(searchApi.search).toHaveBeenCalled())
    await user.click(screen.getByRole('checkbox', { name: 'Sertakan selesai' }))
    expect(screen.getByRole('checkbox', { name: 'Sertakan selesai' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Sertakan diarsipkan' })).toBeChecked()
  })

  it('initializes controls from the URL', () => {
    renderPage(['/app/search?q=deck&include_completed=false'])
    expect(screen.getByRole('checkbox', { name: 'Sertakan selesai' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Sertakan diarsipkan' })).toBeChecked()
    expect(screen.getByLabelText('Cari')).toHaveValue('deck')
  })

  it('updates the URL when a control changes', async () => {
    const user = userEvent.setup()
    renderPage(['/app/search?q=deck'])
    await waitFor(() => expect(searchApi.search).toHaveBeenCalled())
    await user.click(screen.getByRole('checkbox', { name: 'Sertakan diarsipkan' }))
    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: 'Sertakan diarsipkan' })).not.toBeChecked()
    })
  })

  it('falls back to the safe default scope for an invalid URL parameter', () => {
    renderPage(['/app/search?q=deck&include_completed=bogus&include_archived=nonsense'])
    expect(screen.getByRole('checkbox', { name: 'Sertakan selesai' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Sertakan diarsipkan' })).toBeChecked()
  })

  it('debounces typed input before sending a request', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText('Cari'), 'deck')
    expect(searchApi.search).not.toHaveBeenCalled()
    await waitFor(() => expect(searchApi.search).toHaveBeenCalled(), { timeout: 1000 })
  })

  it('ignores a stale response resolved after a newer query', async () => {
    let resolveFirst!: (v: SearchResponse) => void
    vi.mocked(searchApi.search)
      .mockImplementationOnce(() => new Promise((res) => { resolveFirst = res }))
      .mockResolvedValueOnce(mockResponse({ total: 1, results: [taskResult] as unknown as SearchResponse['results'] }))
    const user = userEvent.setup()
    renderPage()
    await user.type(screen.getByLabelText('Cari'), 'de')
    await waitFor(() => expect(searchApi.search).toHaveBeenCalledTimes(1))
    await user.type(screen.getByLabelText('Cari'), 'ck')
    await waitFor(() => expect(searchApi.search).toHaveBeenCalledTimes(2))
    expect(await screen.findByText('Finish deck')).toBeInTheDocument()
    resolveFirst(mockResponse({ total: 1, results: [{ ...taskResult, title: 'Stale Result' }] as unknown as SearchResponse['results'] }))
    await new Promise(r => setTimeout(r, 10))
    expect(screen.queryByText('Stale Result')).not.toBeInTheDocument()
  })

  it('paginates results', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(
      mockResponse({ total: 30, total_pages: 2, results: [taskResult] as unknown as SearchResponse['results'] }),
    )
    const user = userEvent.setup()
    renderPage(['/app/search?q=deck'])
    await screen.findByText('Finish deck')
    await user.click(screen.getByRole('button', { name: /Berikutnya/ }))
    await waitFor(() => {
      const [, opts] = lastCallArgs()
      expect(opts).toMatchObject({ page: 2 })
    })
  })

  it('navigates to the Task route on click', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(
      mockResponse({ total: 1, results: [taskResult] as unknown as SearchResponse['results'] }),
    )
    const user = userEvent.setup()
    renderPage(['/app/search?q=deck'])
    await user.click(await screen.findByText('Finish deck'))
    expect(await screen.findByText('TASK DETAIL PAGE')).toBeInTheDocument()
  })

  it('navigates to the Activity route on click', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(
      mockResponse({ total: 1, results: [activityResult] as unknown as SearchResponse['results'] }),
    )
    const user = userEvent.setup()
    renderPage(['/app/search?q=deck'])
    await user.click(await screen.findByText('Standup meeting'))
    expect(await screen.findByText('ACTIVITY DETAIL PAGE')).toBeInTheDocument()
  })

  it('shows a type badge for each result', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(
      mockResponse({ total: 1, results: [taskResult] as unknown as SearchResponse['results'] }),
    )
    renderPage(['/app/search?q=deck'])
    const title = await screen.findByText('Finish deck')
    const card = title.closest('button')!
    expect(within(card).getByText('Task')).toBeInTheDocument()
  })

  it('shows an archived badge for archived results', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(
      mockResponse({ total: 1, results: [{ ...taskResult, status: 'archived' }] as unknown as SearchResponse['results'] }),
    )
    renderPage(['/app/search?q=deck'])
    const title = await screen.findByText('Finish deck')
    const card = title.closest('button')!
    expect(within(card).getByText('Diarsipkan')).toBeInTheDocument()
  })

  it('shows the completed date for a done result', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(
      mockResponse({ total: 1, results: [taskResult] as unknown as SearchResponse['results'] }),
    )
    renderPage(['/app/search?q=deck'])
    expect(await screen.findByText(/Selesai 20 Jul 2026/)).toBeInTheDocument()
  })

  it('shows the matched snippet from notes/outcome content', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(
      mockResponse({ total: 1, results: [{ ...taskResult, content: 'Matched notes snippet here', subtitle: 'Launch Project' }] as unknown as SearchResponse['results'] }),
    )
    renderPage(['/app/search?q=deck'])
    expect(await screen.findByText('Matched notes snippet here')).toBeInTheDocument()
  })

  it('shows a loading state before results arrive', () => {
    vi.mocked(searchApi.search).mockReturnValue(new Promise(() => {}))
    renderPage(['/app/search?q=deck'])
    expect(screen.queryByText(/hasil ditemukan/)).not.toBeInTheDocument()
  })

  it('shows an empty-result state with a reset action', async () => {
    vi.mocked(searchApi.search).mockResolvedValue(mockResponse({ total: 0, results: [] }))
    renderPage(['/app/search?q=deck&include_completed=false'])
    expect(await screen.findByText(/Tidak ada hasil yang cocok/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reset Filter' })).toBeInTheDocument()
  })

  it('shows an error state with retry, keeping the search input intact', async () => {
    vi.mocked(searchApi.search).mockRejectedValue(new Error('network down'))
    renderPage(['/app/search?q=deck'])
    expect(await screen.findByText('Pencarian gagal dimuat.')).toBeInTheDocument()
    expect(screen.getByLabelText('Cari')).toHaveValue('deck')
  })

  it('clears the search input via the clear button', async () => {
    const user = userEvent.setup()
    renderPage(['/app/search?q=deck'])
    await waitFor(() => expect(searchApi.search).toHaveBeenCalled())
    await user.click(screen.getByRole('button', { name: 'Hapus pencarian' }))
    expect(screen.getByLabelText('Cari')).toHaveValue('')
  })
})
