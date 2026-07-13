import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { WorkspaceOverview } from './WorkspaceOverview'
import { ModuleContext } from './ModuleContext'
import { ToastProvider } from '../../components/Toast/Toast'
import { projectsApi, tasksApi, activitiesApi, workspaceItemsApi } from '../../api/workspace'

vi.mock('../../api/workspace', async () => {
  const actual = await vi.importActual<typeof import('../../api/workspace')>('../../api/workspace')
  return {
    ...actual,
    projectsApi: { list: vi.fn() },
    tasksApi: { list: vi.fn(), update: vi.fn() },
    activitiesApi: { list: vi.fn(), update: vi.fn() },
    workspaceItemsApi: { list: vi.fn() },
  }
})

function renderOverview(module: 'workspace' | 'ardspace' = 'workspace') {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[module === 'workspace' ? '/app/workspace' : '/app/ardspace']}>
        <ModuleContext.Provider value={module}>
          <Routes>
            <Route path="/app/workspace" element={<WorkspaceOverview />} />
            <Route path="/app/ardspace" element={<WorkspaceOverview />} />
          </Routes>
        </ModuleContext.Provider>
      </MemoryRouter>
    </ToastProvider>,
  )
}

describe('WorkspaceOverview actionable metrics', () => {
  beforeEach(() => {
    vi.mocked(projectsApi.list).mockResolvedValue({ projects: [] })
    vi.mocked(tasksApi.list).mockResolvedValue({ tasks: [] })
    vi.mocked(activitiesApi.list).mockResolvedValue({ activities: [] })
    vi.mocked(workspaceItemsApi.list).mockResolvedValue({ items: [], page: 1, page_size: 1, total: 0, total_pages: 0 })
  })

  it('renders Proyek Aktif as a link to /workspace/projects?status=active', async () => {
    renderOverview()
    const link = await screen.findByRole('link', { name: /proyek aktif/i })
    expect(link).toHaveAttribute('href', '/app/workspace/projects?status=active')
  })

  it('renders Task Terbuka as a link with item_type=task&status_group=open', async () => {
    renderOverview()
    const link = await screen.findByRole('link', { name: /task terbuka/i })
    expect(link.getAttribute('href')).toContain('item_type=task')
    expect(link.getAttribute('href')).toContain('status_group=open')
  })

  it('renders Task Terlambat as a link with overdue=true', async () => {
    renderOverview()
    const link = await screen.findByRole('link', { name: /task terlambat/i })
    expect(link.getAttribute('href')).toContain('item_type=task')
    expect(link.getAttribute('href')).toContain('overdue=true')
  })

  it('renders Aktivitas Minggu Ini as a link with item_type=activity and a date range', async () => {
    renderOverview()
    const link = await screen.findByRole('link', { name: /aktivitas minggu ini/i })
    const href = link.getAttribute('href') ?? ''
    expect(href).toContain('item_type=activity')
    expect(href).toMatch(/date_from=\d{4}-\d{2}-\d{2}/)
    expect(href).toMatch(/date_to=\d{4}-\d{2}-\d{2}/)
  })

  it('points every metric at /workspace/* when module is workspace', async () => {
    renderOverview('workspace')
    const links = await screen.findAllByRole('link', { name: /proyek aktif|task terbuka|task terlambat|aktivitas minggu ini/i })
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^\/app\/workspace\//)
    }
  })

  it('points every metric at /ardspace/* when module is ardspace', async () => {
    renderOverview('ardspace')
    const links = await screen.findAllByRole('link', { name: /proyek aktif|task terbuka|task terlambat|aktivitas minggu ini/i })
    for (const link of links) {
      expect(link.getAttribute('href')).toMatch(/^\/app\/ardspace\//)
    }
  })

  it('shows a numeric count of zero as still-clickable, not disabled', async () => {
    renderOverview()
    const link = await screen.findByRole('link', { name: /task terlambat/i })
    expect(link).toHaveTextContent('0')
    expect(link).not.toHaveAttribute('aria-disabled')
  })

  it('shows a loading placeholder before data resolves', () => {
    vi.mocked(workspaceItemsApi.list).mockReturnValue(new Promise(() => {}))
    renderOverview()
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)
  })

  it('shows an error indicator per-card without blanking the whole Overview', async () => {
    vi.mocked(workspaceItemsApi.list).mockRejectedValue(new Error('boom'))
    renderOverview()
    await waitFor(() => {
      const link = screen.getByRole('link', { name: /task terbuka/i })
      expect(link).toHaveTextContent('!')
    })
    // Overview heading still renders — page isn't blank.
    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument()
  })

  it('reflects the real Proyek Aktif count in the metric card', async () => {
    vi.mocked(projectsApi.list).mockResolvedValue({
      projects: [
        { id: 1, module: 'workspace', category_id: null, name: 'A', description: '', deadline: null, status: 'active', sort_order: 0, tasks: [], created_at: '', updated_at: '' },
        { id: 2, module: 'workspace', category_id: null, name: 'B', description: '', deadline: null, status: 'active', sort_order: 0, tasks: [], created_at: '', updated_at: '' },
      ],
    })
    renderOverview()
    const link = await screen.findByRole('link', { name: /proyek aktif/i })
    await waitFor(() => expect(link).toHaveTextContent('2'))
  })

  it('caps the Proyek Aktif preview list at 5 and shows a "Lihat Semua" link', async () => {
    const projects = Array.from({ length: 8 }).map((_, i) => ({
      id: i + 1, module: 'workspace' as const, category_id: null, name: `Project ${i + 1}`,
      description: '', deadline: null, status: 'active' as const, sort_order: 0, tasks: [], created_at: '', updated_at: '',
    }))
    vi.mocked(projectsApi.list).mockResolvedValue({ projects })
    renderOverview()
    await screen.findByText('Project 1')
    expect(screen.getAllByText(/^Project \d$/).length).toBeLessThanOrEqual(5)
    expect(screen.getByRole('button', { name: /Lihat Semua Proyek Aktif/i })).toBeInTheDocument()
  })
})
