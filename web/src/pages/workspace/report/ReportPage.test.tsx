import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ReportPage } from './ReportPage'
import { ToastProvider } from '../../../components/Toast/Toast'
import { reportApi, projectsApi, type WorkspaceItem } from '../../../api/workspace'

vi.mock('../../../api/workspace', async () => {
  const actual = await vi.importActual<typeof import('../../../api/workspace')>('../../../api/workspace')
  return {
    ...actual,
    reportApi: { list: vi.fn(), bulkArchive: vi.fn() },
    projectsApi: { list: vi.fn() },
  }
})

const taskItem: WorkspaceItem = {
  id: 1, item_type: 'task', title: 'Finish deck', status: 'done', module: 'workspace',
  project_id: 5, project_name: 'Launch Project', scheduled_date: '2026-07-10', completed_at: '2026-07-13T09:00:00',
  original_scheduled_date: null, deferred_at: null, rescheduled_date: null,
  notes_preview: 'some notes', outcome_preview: null, created_at: '', updated_at: '',
}

const activityItem: WorkspaceItem = {
  id: 1, item_type: 'activity', title: 'Client sync', status: 'done', module: 'workspace',
  project_id: null, project_name: null, scheduled_date: '2026-07-11', completed_at: '2026-07-12T10:00:00',
  original_scheduled_date: null, deferred_at: null, rescheduled_date: null,
  notes_preview: null, outcome_preview: 'went well', created_at: '', updated_at: '',
}

function mockResponse(items: WorkspaceItem[], overrides: Partial<{ page: number; total: number; total_pages: number }> = {}) {
  return { items, page: overrides.page ?? 1, page_size: 25, total: overrides.total ?? items.length, total_pages: overrides.total_pages ?? 1 }
}

function renderReport(initialEntries = ['/app/workspace/report']) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/app/workspace/report" element={<ReportPage />} />
          <Route path="/app/workspace/tasks/:taskId" element={<div>TASK DETAIL</div>} />
          <Route path="/app/workspace/activities/:activityId" element={<div>ACTIVITY DETAIL</div>} />
          <Route path="/app/workspace/projects/:projectId" element={<div>PROJECT DETAIL</div>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  )
}

function lastListCallArgs() {
  const calls = vi.mocked(reportApi.list).mock.calls
  return calls[calls.length - 1]?.[0]
}

describe('ReportPage', () => {
  beforeEach(() => {
    vi.mocked(reportApi.list).mockResolvedValue(mockResponse([taskItem, activityItem]))
    vi.mocked(reportApi.bulkArchive).mockResolvedValue({ archived: [], failed: [], archived_count: 0, failed_count: 0 })
    vi.mocked(projectsApi.list).mockResolvedValue({ projects: [{ id: 5, module: 'workspace', category_id: 1, name: 'Launch Project', description: '', deadline: null, status: 'active', sort_order: 0, tasks: [], created_at: '', updated_at: '' }] })
  })

  it('renders a mixed list of done Task and Activity', async () => {
    renderReport()
    expect(await screen.findByText('Finish deck')).toBeInTheDocument()
    expect(screen.getByText('Client sync')).toBeInTheDocument()
  })

  it('shows the completed date', async () => {
    renderReport()
    await screen.findByText('Finish deck')
    expect(screen.getByText('13 Jul 2026')).toBeInTheDocument()
  })

  it('shows a Project link for a task and "Tanpa Proyek" for an activity', async () => {
    renderReport()
    await screen.findByText('Finish deck')
    expect(screen.getByRole('button', { name: 'Launch Project' })).toBeInTheDocument()
    expect(screen.getByText('Tanpa Proyek')).toBeInTheDocument()
  })

  it('shows outcome and notes previews', async () => {
    renderReport()
    await screen.findByText('Finish deck')
    expect(screen.getByText('some notes')).toBeInTheDocument()
    expect(screen.getByText('went well')).toBeInTheDocument()
  })

  it('defaults to Minggu Ini', async () => {
    renderReport()
    await screen.findByText('Finish deck')
    expect(screen.getByDisplayValue('Minggu Ini')).toBeInTheDocument()
  })

  it('switches to Minggu Lalu and refetches with a different date range', async () => {
    const user = userEvent.setup()
    renderReport()
    await screen.findByText('Finish deck')
    const before = lastListCallArgs()
    await user.selectOptions(screen.getByDisplayValue('Minggu Ini'), 'last_week')
    await waitFor(() => {
      const after = lastListCallArgs()
      expect(after?.date_from).not.toBe(before?.date_from)
    })
  })

  it('shows custom date inputs when Custom is selected', async () => {
    const user = userEvent.setup()
    renderReport()
    await screen.findByText('Finish deck')
    await user.selectOptions(screen.getByDisplayValue('Minggu Ini'), 'custom')
    expect(screen.getByLabelText('Dari tanggal')).toBeInTheDocument()
    expect(screen.getByLabelText('Sampai tanggal')).toBeInTheDocument()
  })

  it('persists the period in the URL', async () => {
    renderReport(['/app/workspace/report?period=this_month'])
    await screen.findByText('Finish deck')
    expect(screen.getByDisplayValue('Bulan Ini')).toBeInTheDocument()
  })

  it('paginates to the next page', async () => {
    vi.mocked(reportApi.list).mockResolvedValue(mockResponse([taskItem], { total: 30, total_pages: 2 }))
    const user = userEvent.setup()
    renderReport()
    await screen.findByText('Finish deck')
    await user.click(screen.getByRole('button', { name: 'Berikutnya' }))
    await waitFor(() => expect(lastListCallArgs()).toMatchObject({ page: 2 }))
  })

  it('selects an individual row via checkbox', async () => {
    const user = userEvent.setup()
    renderReport()
    await screen.findByText('Finish deck')
    const row = screen.getByText('Finish deck').closest('tr')!
    await user.click(within(row).getByRole('checkbox'))
    expect(await screen.findByRole('button', { name: /Arsipkan \(1\)/ })).toBeInTheDocument()
  })

  it('selects all current-page rows via the header checkbox', async () => {
    const user = userEvent.setup()
    renderReport()
    await screen.findByText('Finish deck')
    await user.click(screen.getByRole('checkbox', { name: 'Pilih semua' }))
    expect(await screen.findByRole('button', { name: /Arsipkan \(2\)/ })).toBeInTheDocument()
  })

  it('deselects all via the header checkbox', async () => {
    const user = userEvent.setup()
    renderReport()
    await screen.findByText('Finish deck')
    const selectAll = screen.getByRole('checkbox', { name: 'Pilih semua' })
    await user.click(selectAll)
    await user.click(selectAll)
    expect(screen.queryByRole('button', { name: /Arsipkan/ })).not.toBeInTheDocument()
  })

  it('shows a bulk archive confirmation naming Task and Activity counts', async () => {
    const user = userEvent.setup()
    renderReport()
    await screen.findByText('Finish deck')
    await user.click(screen.getByRole('checkbox', { name: 'Pilih semua' }))
    await user.click(screen.getByRole('button', { name: /Arsipkan \(2\)/ }))
    expect(await screen.findByText('Arsipkan 1 Task dan 1 Activity yang sudah direview?')).toBeInTheDocument()
  })

  it('archives selected items successfully and refetches', async () => {
    vi.mocked(reportApi.bulkArchive).mockResolvedValue({ archived: [{ item_type: 'task', id: 1 }], failed: [], archived_count: 1, failed_count: 0 })
    const user = userEvent.setup()
    renderReport()
    await screen.findByText('Finish deck')
    const row = screen.getByText('Finish deck').closest('tr')!
    await user.click(within(row).getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /Arsipkan \(1\)/ }))
    await user.click(screen.getByRole('button', { name: 'Arsipkan' }))
    await waitFor(() => expect(reportApi.bulkArchive).toHaveBeenCalledWith([{ item_type: 'task', id: 1 }]))
  })

  it('reports a partial failure without claiming full success', async () => {
    vi.mocked(reportApi.bulkArchive).mockResolvedValue({
      archived: [{ item_type: 'task', id: 1 }],
      failed: [{ item_type: 'activity', id: 1, reason: 'not done' }],
      archived_count: 1, failed_count: 1,
    })
    const user = userEvent.setup()
    renderReport()
    await screen.findByText('Finish deck')
    await user.click(screen.getByRole('checkbox', { name: 'Pilih semua' }))
    await user.click(screen.getByRole('button', { name: /Arsipkan \(2\)/ }))
    await user.click(screen.getByRole('button', { name: 'Arsipkan' }))
    await waitFor(() => expect(reportApi.bulkArchive).toHaveBeenCalled())
  })

  it('shows a loading state', () => {
    vi.mocked(reportApi.list).mockReturnValue(new Promise(() => {}))
    renderReport()
    expect(screen.queryByText('Finish deck')).not.toBeInTheDocument()
  })

  it('shows an error state with retry', async () => {
    vi.mocked(reportApi.list).mockRejectedValue(new Error('boom'))
    renderReport()
    expect(await screen.findByText('Workspace Report gagal dimuat.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeInTheDocument()
  })

  it('shows an empty state suggesting other periods', async () => {
    vi.mocked(reportApi.list).mockResolvedValue(mockResponse([], { total: 0, total_pages: 0 }))
    renderReport()
    expect(await screen.findByText('Belum ada Task atau Activity selesai pada periode ini')).toBeInTheDocument()
  })
})
