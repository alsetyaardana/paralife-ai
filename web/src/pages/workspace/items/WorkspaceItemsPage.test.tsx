import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkspaceItemsPage } from './WorkspaceItemsPage'
import { ToastProvider } from '../../../components/Toast/Toast'
import { workspaceItemsApi, projectsApi, categoriesApi, tasksApi, activitiesApi, type WorkspaceItem, type Task, type Activity } from '../../../api/workspace'
import { attachmentsApi } from '../../../api/attachments'
import { ModuleContext, type WorkspaceModule } from '../ModuleContext'

vi.mock('../../../api/workspace', async () => {
  const actual = await vi.importActual<typeof import('../../../api/workspace')>('../../../api/workspace')
  return {
    ...actual,
    workspaceItemsApi: { list: vi.fn() },
    projectsApi: { list: vi.fn(), options: vi.fn() },
    categoriesApi: { list: vi.fn() },
    tasksApi: { create: vi.fn(), update: vi.fn(), get: vi.fn() },
    activitiesApi: { create: vi.fn(), update: vi.fn(), get: vi.fn() },
  }
})

vi.mock('../../../api/attachments', () => ({
  attachmentsApi: {
    list: vi.fn(),
    upload: vi.fn(),
    delete: vi.fn(),
  },
}))

const taskItem: WorkspaceItem = {
  id: 1, item_type: 'task', title: 'Review deck', status: 'todo', module: 'workspace',
  project_id: 5, project_name: 'Launch Project', scheduled_date: '2026-08-01', completed_at: null,
  original_scheduled_date: null, deferred_at: null, rescheduled_date: null,
  notes_preview: null, outcome_preview: null, created_at: '2026-07-01T00:00:00', updated_at: '2026-07-01T00:00:00',
}

const activityItem: WorkspaceItem = {
  id: 1, item_type: 'activity', title: 'Team sync', status: 'deferred', module: 'workspace',
  project_id: null, project_name: null, scheduled_date: '2026-08-02', completed_at: null,
  original_scheduled_date: '2026-07-28', deferred_at: '2026-07-27T00:00:00', rescheduled_date: null,
  notes_preview: null, outcome_preview: null, created_at: '2026-07-01T00:00:00', updated_at: '2026-07-01T00:00:00',
}

function lastCallArgs() {
  const calls = vi.mocked(workspaceItemsApi.list).mock.calls
  return calls[calls.length - 1]?.[0]
}

function mockResponse(items: WorkspaceItem[], overrides: Partial<{ page: number; total: number; total_pages: number }> = {}) {
  return {
    items, page: overrides.page ?? 1, page_size: 25,
    total: overrides.total ?? items.length, total_pages: overrides.total_pages ?? 1,
  }
}

function PageHarness({ module }: { module: WorkspaceModule }) {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <ModuleContext.Provider value={module}>
      <output data-testid="location">{location.pathname}{location.search}</output>
      <button type="button" onClick={() => navigate(-1)}>Test Back</button>
      <button type="button" onClick={() => navigate('/app/ardspace/items')}>Test Ardspace</button>
      <button type="button" onClick={() => navigate('?page=2')}>Test Page 2</button>
      <WorkspaceItemsPage />
    </ModuleContext.Provider>
  )
}

function renderPage(initialEntries = ['/app/workspace/items']) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/app/workspace/items" element={<PageHarness module="workspace" />} />
          <Route path="/app/ardspace/items" element={<PageHarness module="ardspace" />} />
          <Route path="/app/workspace/tasks/:taskId" element={<div>TASK DETAIL PAGE</div>} />
          <Route path="/app/workspace/activities/:activityId" element={<div>ACTIVITY DETAIL PAGE</div>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  )
}

const fullTask: Task = {
  id: 1, project_id: 5, project_name: 'Launch Project', module: 'workspace', activity_type: 'task',
  title: 'Review deck', notes: '', outcome: null, quadrant: 'Q1', status: 'todo', progress: 0, deadline: null,
  timebox_date: null, timebox_start: null, timebox_end: null, estimate_minutes: 0, actual_minutes: 0,
  original_scheduled_date: null, deferred_at: null, rescheduled_date: null, completed_at: null,
  created_at: '2026-07-01T00:00:00', updated_at: '2026-07-01T00:00:00',
}

const fullActivity: Activity = {
  id: 1, module: 'workspace', category_id: 1, activity_type: 'general', title: 'Team sync',
  notes: '', outcome: '', quadrant: 'Q1', status: 'deferred', deadline: null, timebox_date: null,
  timebox_start: null, timebox_end: null, estimate_minutes: 0, actual_minutes: 0,
  original_scheduled_date: '2026-07-28', deferred_at: '2026-07-27T00:00:00', rescheduled_date: null,
  completed_at: null, created_at: '2026-07-01T00:00:00', updated_at: '2026-07-01T00:00:00',
}

describe('WorkspaceItemsPage', () => {
  beforeEach(() => {
    vi.mocked(workspaceItemsApi.list).mockResolvedValue(mockResponse([taskItem, activityItem]))
    vi.mocked(projectsApi.list).mockResolvedValue({ projects: [{ id: 5, module: 'workspace', category_id: 1, name: 'Launch Project', description: '', deadline: null, status: 'active', sort_order: 0, tasks: [], created_at: '', updated_at: '' }] })
    vi.mocked(projectsApi.options).mockResolvedValue({
      items: [{ id: 5, name: 'Launch Project' }],
      page: 1, page_size: 20, total: 1, total_pages: 1, has_more: false,
    })
    vi.mocked(categoriesApi.list).mockResolvedValue({ categories: [{ id: 1, module: 'workspace', name: 'Ops', color: '#000', sort_order: 0 }] })
    vi.mocked(tasksApi.get).mockResolvedValue(fullTask)
    vi.mocked(activitiesApi.get).mockResolvedValue(fullActivity)
    vi.mocked(attachmentsApi.list).mockResolvedValue([])
    vi.mocked(attachmentsApi.upload).mockResolvedValue({
      id: 'attachment-1', entity_type: 'task', entity_id: 1, original_name: 'notes.txt',
      mime_type: 'text/plain', file_size: 5, previewable: true,
      preview_url: '/api/attachments/attachment-1/preview',
      download_url: '/api/attachments/attachment-1/download',
      created_at: '2026-07-01T00:00:00',
    })
    vi.mocked(attachmentsApi.delete).mockResolvedValue({ ok: true })
  })

  it('renders mixed Task and Activity rows with distinct type badges', async () => {
    renderPage()
    expect(await screen.findByText('Review deck')).toBeInTheDocument()
    expect(screen.getByText('Team sync')).toBeInTheDocument()
    const table = screen.getByRole('table')
    expect(within(table).getByText('Task')).toBeInTheDocument()
    expect(within(table).getByText('Activity')).toBeInTheDocument()
  })

  it('shows deferred information for a deferred item', async () => {
    renderPage()
    await screen.findByText('Team sync')
    expect(screen.getByText(/Tertunda sejak/)).toBeInTheDocument()
  })

  it('opens the large edit modal (not the detail route) when a task row is clicked', async () => {
    const user = userEvent.setup()
    renderPage()
    const row = await screen.findByText('Review deck')
    await user.click(row)
    expect(await screen.findByRole('dialog', { name: 'Edit Task' })).toBeInTheDocument()
    expect(tasksApi.get).toHaveBeenCalledWith(1)
    expect(await screen.findByRole('heading', { name: 'Lampiran (0)' })).toBeInTheDocument()
    expect(screen.queryByText('TASK DETAIL PAGE')).not.toBeInTheDocument()
  })

  it('opens the large edit modal (not the detail route) when an activity row is clicked', async () => {
    const user = userEvent.setup()
    renderPage()
    const row = await screen.findByText('Team sync')
    await user.click(row)
    expect(await screen.findByRole('dialog', { name: 'Edit Aktivitas' })).toBeInTheDocument()
    expect(activitiesApi.get).toHaveBeenCalledWith(1)
    expect(await screen.findByRole('heading', { name: 'Lampiran (0)' })).toBeInTheDocument()
    expect(screen.queryByText('ACTIVITY DETAIL PAGE')).not.toBeInTheDocument()
  })

  it('still links to the Task detail route from inside the edit modal', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByText('Review deck'))
    await user.click(await screen.findByRole('button', { name: /Buka halaman detail/ }))
    expect(await screen.findByText('TASK DETAIL PAGE')).toBeInTheDocument()
  })

  it('requests item_type=task when the Type filter is changed to Task', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    const typeSelect = screen.getByDisplayValue('Semua Tipe')
    await user.selectOptions(typeSelect, 'task')
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall).toMatchObject({ item_type: 'task' })
    })
  })

  it('requests the selected status filter', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    const statusSelect = screen.getByDisplayValue('Semua aktif')
    await user.selectOptions(statusSelect, 'pending')
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall).toMatchObject({ status: 'pending' })
    })
  })

  it('labels the default status option "Semua aktif", not "Semua status"', async () => {
    renderPage()
    await screen.findByText('Review deck')
    expect(screen.getByDisplayValue('Semua aktif')).toBeInTheDocument()
    expect(screen.queryByText('Semua status')).not.toBeInTheDocument()
  })

  it('does not send status=archived on the default request', async () => {
    renderPage()
    await screen.findByText('Review deck')
    const lastCall = lastCallArgs()
    expect(lastCall?.status).toBeUndefined()
    expect(lastCall?.status).not.toBe('archived')
  })

  it('sends status=archived only when Diarsipkan is explicitly selected', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    const statusSelect = screen.getByDisplayValue('Semua aktif')
    await user.selectOptions(statusSelect, 'archived')
    await waitFor(() => {
      expect(lastCallArgs()).toMatchObject({ status: 'archived' })
    })
    expect(screen.getByTestId('location').textContent).toContain('status=archived')
  })

  it('removes the exact status from the URL when switching back to Semua aktif', async () => {
    const user = userEvent.setup()
    renderPage(['/app/workspace/items?status=archived'])
    await screen.findByText('Review deck')
    const statusSelect = screen.getByDisplayValue('Diarsipkan')
    await user.selectOptions(statusSelect, '')
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall?.status).toBeUndefined()
    })
    const url = screen.getByTestId('location').textContent ?? ''
    expect(url).not.toContain('status=')
    expect(screen.getByDisplayValue('Semua aktif')).toBeInTheDocument()
  })

  it('paginates correctly over the active (non-archived) dataset at default filters', async () => {
    vi.mocked(workspaceItemsApi.list).mockImplementation(async (filters) => (
      filters?.page === 2
        ? mockResponse([{ ...taskItem, id: 2, title: 'Active page two' }], { page: 2, total: 30, total_pages: 2 })
        : mockResponse([taskItem], { page: 1, total: 30, total_pages: 2 })
    ))
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    expect(lastCallArgs()?.status).toBeUndefined()
    expect(screen.getByRole('button', { name: /Berikutnya/ })).not.toBeDisabled()
    await user.click(screen.getByRole('button', { name: /Berikutnya/ }))
    expect(await screen.findByText('Active page two')).toBeInTheDocument()
    expect(lastCallArgs()).toMatchObject({ page: 2, status: undefined })
  })

  it('requests the selected project filter', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    const projectSelect = screen.getByDisplayValue('Semua Proyek')
    await user.selectOptions(projectSelect, '5')
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall).toMatchObject({ project_id: 5 })
    })
  })

  it('resets to page 1 when a filter changes', async () => {
    const user = userEvent.setup()
    renderPage(['/app/workspace/items?page=3'])
    await screen.findByText('Review deck')
    const statusSelect = screen.getByDisplayValue('Semua aktif')
    await user.selectOptions(statusSelect, 'done')
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall).toMatchObject({ page: 1, status: 'done' })
    })
  })

  it('paginates to the next page without duplicating filters', async () => {
    const secondPageItem = { ...taskItem, id: 2, title: 'Second page row' }
    vi.mocked(workspaceItemsApi.list).mockImplementation(async (filters) => (
      filters?.page === 2
        ? mockResponse([secondPageItem], { page: 2, total: 30, total_pages: 2 })
        : mockResponse([taskItem], { page: 1, total: 30, total_pages: 2 })
    ))
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    await user.click(screen.getByRole('button', { name: /Berikutnya/ }))
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall).toMatchObject({ page: 2 })
    })
    expect(screen.getByTestId('location')).toHaveTextContent('/app/workspace/items?page=2')
    expect(await screen.findByText('Second page row')).toBeInTheDocument()
    expect(screen.queryByText('Review deck')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Berikutnya/ })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Test Back' }))
    expect(await screen.findByText('Review deck')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/app/workspace/items')
    expect(lastCallArgs()).toMatchObject({ page: 1 })
  })

  it('keeps URL, API parameters, and page reset synchronized for filters', async () => {
    const user = userEvent.setup()
    renderPage(['/app/workspace/items?page=3'])
    await screen.findByText('Review deck')

    await user.selectOptions(screen.getByDisplayValue('Semua Tipe'), 'task')
    await user.selectOptions(screen.getByDisplayValue('Semua aktif'), 'pending')
    await user.type(screen.getByPlaceholderText(/Cari task/), 'deck')
    await user.keyboard('{Enter}')
    await user.type(screen.getByLabelText('Dari tanggal'), '2026-08-01')
    await user.type(screen.getByLabelText('Sampai tanggal'), '2026-08-31')

    await waitFor(() => {
      expect(lastCallArgs()).toMatchObject({
        page: 1,
        item_type: 'task',
        status: 'pending',
        search: 'deck',
        date_from: '2026-08-01',
        date_to: '2026-08-31',
      })
    })
    const url = screen.getByTestId('location').textContent ?? ''
    expect(url).toContain('item_type=task')
    expect(url).toContain('status=pending')
    expect(url).toContain('search=deck')
    expect(url).toContain('date_from=2026-08-01')
    expect(url).toContain('date_to=2026-08-31')
    expect(url).not.toContain('page=')
  })

  it('refetches with module=ardspace when route context changes', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    await user.click(screen.getByRole('button', { name: 'Test Ardspace' }))
    await waitFor(() => expect(lastCallArgs()).toMatchObject({ module: 'ardspace' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/app/ardspace/items')
  })

  it('does not let a stale page request overwrite the latest page', async () => {
    let resolveFirst!: (value: ReturnType<typeof mockResponse>) => void
    const firstPage = new Promise<ReturnType<typeof mockResponse>>((resolve) => {
      resolveFirst = resolve
    })
    const pageTwoItem = { ...taskItem, id: 2, title: 'Latest page survives' }
    vi.mocked(workspaceItemsApi.list).mockImplementation((filters) => (
      filters?.page === 1
        ? firstPage
        : Promise.resolve(mockResponse([pageTwoItem], { page: 2, total: 30, total_pages: 2 }))
    ))
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: 'Test Page 2' }))
    expect(await screen.findByText('Latest page survives')).toBeInTheDocument()

    resolveFirst(mockResponse([taskItem], { page: 1, total: 30, total_pages: 2 }))
    await waitFor(() => expect(screen.queryByText('Review deck')).not.toBeInTheDocument())
    expect(screen.getByText('Latest page survives')).toBeInTheDocument()
  })

  it('keeps unsaved Task fields while an attachment uploads', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(await screen.findByText('Review deck'))
    const notes = await screen.findByPlaceholderText('Catatan (opsional)')
    await user.type(notes, 'draft stays here')
    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')
    expect(fileInput).not.toBeNull()
    await user.upload(fileInput!, new File(['hello'], 'notes.txt', { type: 'text/plain' }))
    await waitFor(() => expect(attachmentsApi.upload).toHaveBeenCalled())
    expect(notes).toHaveValue('draft stays here')
  })

  it('activates Task attachments only after the first Save creates an entity ID', async () => {
    vi.mocked(tasksApi.create).mockResolvedValue({ ...fullTask, id: 42 })
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    await user.click(screen.getByRole('button', { name: /Tambah/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Tambah Task' }))
    expect(screen.getByText('Lampiran tersedia setelah Task disimpan.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Upload File/ })).not.toBeInTheDocument()

    await user.type(screen.getByPlaceholderText('Judul task'), 'New with attachment')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByRole('button', { name: /Upload File/ })).toBeInTheDocument()
    expect(attachmentsApi.list).toHaveBeenCalledWith('task', 42, expect.anything())
  })

  it('activates Activity attachments only after the first Save creates an entity ID', async () => {
    vi.mocked(activitiesApi.create).mockResolvedValue({ ...fullActivity, id: 43, module: 'ardspace', category_id: null })
    const user = userEvent.setup()
    renderPage(['/app/ardspace/items'])
    await screen.findByText('Review deck')
    await user.click(screen.getByRole('button', { name: /Tambah/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Tambah Activity' }))
    expect(screen.getByText('Lampiran tersedia setelah Activity disimpan.')).toBeInTheDocument()

    await user.type(screen.getByPlaceholderText('Judul aktivitas'), 'New personal activity')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByRole('button', { name: /Upload File/ })).toBeInTheDocument()
    expect(activitiesApi.create).toHaveBeenCalledWith(expect.objectContaining({ module: 'ardspace' }))
    expect(attachmentsApi.list).toHaveBeenCalledWith('activity', 43, expect.anything())
  })

  it('parses filters from the URL on initial load', async () => {
    renderPage(['/app/workspace/items?item_type=activity&status=deferred'])
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall).toMatchObject({ item_type: 'activity', status: 'deferred' })
    })
    expect(screen.getByDisplayValue('Activity')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Tertunda')).toBeInTheDocument()
  })

  it('shows "Terbuka" selected when arriving with status_group=open (M4)', async () => {
    renderPage(['/app/workspace/items?item_type=task&status_group=open'])
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall).toMatchObject({ item_type: 'task', status_group: 'open' })
    })
    expect(screen.getByDisplayValue('Terbuka')).toBeInTheDocument()
  })

  it('clears status_group from the URL when an exact status is picked (M4)', async () => {
    const user = userEvent.setup()
    renderPage(['/app/workspace/items?item_type=task&status_group=open'])
    await screen.findByText('Review deck')
    await user.selectOptions(screen.getByDisplayValue('Terbuka'), 'pending')
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall).toMatchObject({ status: 'pending' })
      expect(lastCall?.status_group).toBeUndefined()
    })
  })

  it('clears exact status from the URL when Terbuka is picked (M4)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    const statusSelect = screen.getByDisplayValue('Semua aktif')
    await user.selectOptions(statusSelect, 'pending')
    await waitFor(() => expect(lastCallArgs()).toMatchObject({ status: 'pending' }))
    await user.selectOptions(screen.getByDisplayValue('Menunggu'), 'open')
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall).toMatchObject({ status_group: 'open' })
      expect(lastCall?.status).toBeUndefined()
    })
  })

  it('falls back to safe defaults for an invalid URL query instead of a blank screen', async () => {
    renderPage(['/app/workspace/items?item_type=bogus&status=nonsense&page=-5'])
    expect(await screen.findByText('Review deck')).toBeInTheDocument()
    const lastCall = lastCallArgs()
    expect(lastCall).toMatchObject({ item_type: 'all', status: undefined, page: 1 })
  })

  it('shows the create dropdown with Tambah Task and Tambah Activity, opening the right form', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    await user.click(screen.getByRole('button', { name: /Tambah/ }))
    expect(screen.getByRole('menuitem', { name: 'Tambah Task' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Tambah Activity' })).toBeInTheDocument()

    await user.click(screen.getByRole('menuitem', { name: 'Tambah Activity' }))
    expect(await screen.findByText('Kategori')).toBeInTheDocument() // ActivityForm-specific field
  })

  it('shows a loading state before data arrives', () => {
    vi.mocked(workspaceItemsApi.list).mockReturnValue(new Promise(() => {}))
    renderPage()
    expect(screen.queryByText('Review deck')).not.toBeInTheDocument()
  })

  it('shows an error state when the request fails', async () => {
    vi.mocked(workspaceItemsApi.list).mockRejectedValue(new Error('network down'))
    renderPage()
    expect(await screen.findByText('Task dan Activity gagal dimuat.')).toBeInTheDocument()
  })

  it('shows an empty state with no filters applied', async () => {
    vi.mocked(workspaceItemsApi.list).mockResolvedValue(mockResponse([], { total: 0, total_pages: 0 }))
    renderPage()
    expect(await screen.findByText('Belum ada Task atau Activity')).toBeInTheDocument()
  })

  it('shows a filtered empty state with a reset action when filters are applied', async () => {
    vi.mocked(workspaceItemsApi.list).mockResolvedValue(mockResponse([], { total: 0, total_pages: 0 }))
    renderPage(['/app/workspace/items?status=done'])
    const emptyTitle = await screen.findByText('Tidak ada item yang cocok dengan filter')
    expect(emptyTitle).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Reset Filter' }).length).toBeGreaterThan(0)
  })

  it('shows completed date when available', async () => {
    vi.mocked(workspaceItemsApi.list).mockResolvedValue(
      mockResponse([{ ...taskItem, status: 'done', completed_at: '2026-07-20T10:00:00' }]),
    )
    renderPage()
    await screen.findByText('Review deck')
    expect(screen.getByText('20 Jul 2026')).toBeInTheDocument()
  })

  it('shows all primary filters and a More Filters control with no active count by default', async () => {
    renderPage()
    await screen.findByText('Review deck')
    expect(screen.getByPlaceholderText('Cari task, activity, atau proyek…')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Semua Tipe')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Semua aktif')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Semua Proyek')).toBeInTheDocument()
    expect(screen.getByLabelText('Dari tanggal')).toBeInTheDocument()
    expect(screen.getByLabelText('Sampai tanggal')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'More Filters' })).toBeInTheDocument()
  })

  it('opens More Filters to reveal the overdue toggle, disabled unless Type=Task', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Review deck')
    await user.click(screen.getByRole('button', { name: 'More Filters' }))
    const overdueToggle = screen.getByRole('checkbox', { name: /Task Terlambat/ })
    expect(overdueToggle).toBeDisabled()
  })

  it('enables and toggles the overdue filter once Type=Task, updating the request and page', async () => {
    const user = userEvent.setup()
    renderPage(['/app/workspace/items?item_type=task&page=2'])
    await screen.findByText('Review deck')
    await user.click(screen.getByRole('button', { name: 'More Filters' }))
    const overdueToggle = screen.getByRole('checkbox', { name: /Task Terlambat/ })
    expect(overdueToggle).toBeEnabled()
    await user.click(overdueToggle)
    await waitFor(() => {
      const lastCall = lastCallArgs()
      expect(lastCall).toMatchObject({ overdue: true, page: 1 })
    })
  })

  it('shows an active count on More Filters when overdue is active', async () => {
    renderPage(['/app/workspace/items?item_type=task&overdue=true'])
    await screen.findByText('Review deck')
    expect(screen.getByRole('button', { name: 'More Filters (1)' })).toBeInTheDocument()
  })

  it('closes More Filters on outside click without losing the current selection', async () => {
    const user = userEvent.setup()
    renderPage(['/app/workspace/items?item_type=task&overdue=true'])
    await screen.findByText('Review deck')
    await user.click(screen.getByRole('button', { name: 'More Filters (1)' }))
    expect(screen.getByRole('checkbox', { name: /Task Terlambat/ })).toBeInTheDocument()
    await user.click(screen.getByText('Task & Activity'))
    expect(screen.queryByRole('checkbox', { name: /Task Terlambat/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'More Filters (1)' })).toBeInTheDocument()
  })
})
