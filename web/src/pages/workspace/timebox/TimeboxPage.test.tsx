import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TimeboxPage } from './TimeboxPage'
import { ToastProvider } from '../../../components/Toast/Toast'
import { ModuleContext } from '../ModuleContext'
import { tasksApi, activitiesApi, type Task, type Activity } from '../../../api/workspace'
import { commandDayApi } from '../../../api/command'

vi.mock('../../../api/workspace', async () => {
  const actual = await vi.importActual<typeof import('../../../api/workspace')>('../../../api/workspace')
  return {
    ...actual,
    tasksApi: { ...actual.tasksApi, list: vi.fn() },
    activitiesApi: { ...actual.activitiesApi, list: vi.fn() },
  }
})

vi.mock('../../../api/command', async () => {
  const actual = await vi.importActual<typeof import('../../../api/command')>('../../../api/command')
  return {
    ...actual,
    commandDayApi: { get: vi.fn() },
  }
})

const emptyDay = {
  date: '2026-07-20', today: '2026-07-20', timeboxes: [], overdue: [], routines: [], routine_logs: [],
}

const baseTask: Task = {
  id: 1, project_id: 1, project_name: 'Proj', module: 'workspace', activity_type: 'task',
  title: 'Unscheduled task', notes: '', outcome: null, quadrant: 'Q2', status: 'todo', progress: 0,
  deadline: null, timebox_date: null, timebox_start: null, timebox_end: null, estimate_minutes: 0,
  actual_minutes: 0, original_scheduled_date: null, deferred_at: null, rescheduled_date: null,
  completed_at: null, created_at: '', updated_at: '',
}

const baseActivity: Activity = {
  id: 1, module: 'workspace', category_id: null, category_name: null, activity_type: 'general',
  title: 'Unscheduled activity', notes: '', outcome: '', quadrant: 'Q2', status: 'todo',
  deadline: null, timebox_date: null, timebox_start: null, timebox_end: null, estimate_minutes: 0,
  actual_minutes: 0, original_scheduled_date: null, deferred_at: null, rescheduled_date: null,
  completed_at: null, created_at: '', updated_at: '',
}

function renderPage(module: 'workspace' | 'ardspace' = 'workspace') {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/app/workspace/timebox?date=2026-07-20']}>
        <ModuleContext.Provider value={module}>
          <TimeboxPage />
        </ModuleContext.Provider>
      </MemoryRouter>
    </ToastProvider>,
  )
}

function mockLists(tasks: Task[], activities: Activity[]) {
  vi.mocked(tasksApi.list).mockImplementation(({ status } = {}) => {
    const filtered = status ? tasks.filter(t => t.status === status) : tasks
    return Promise.resolve({ tasks: filtered })
  })
  vi.mocked(activitiesApi.list).mockImplementation(({ status } = {}) => {
    const filtered = status ? activities.filter(a => a.status === status) : activities
    return Promise.resolve({ activities: filtered })
  })
}

describe('TimeboxPage backlog sections', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(commandDayApi.get).mockResolvedValue(emptyDay)
  })

  it('shows an unscheduled Task in the Task backlog section', async () => {
    mockLists([baseTask], [])
    renderPage()
    await waitFor(() => expect(screen.getByText('Task Belum Dijadwalkan (1)')).toBeInTheDocument())
    expect(screen.getByText('Unscheduled task')).toBeInTheDocument()
    expect(screen.getByText('Activity Belum Dijadwalkan (0)')).toBeInTheDocument()
  })

  it('shows an unscheduled Activity in the Activity backlog section', async () => {
    mockLists([], [baseActivity])
    renderPage()
    await waitFor(() => expect(screen.getByText('Activity Belum Dijadwalkan (1)')).toBeInTheDocument())
    expect(screen.getByText('Unscheduled activity')).toBeInTheDocument()
    expect(screen.getByText('Task Belum Dijadwalkan (0)')).toBeInTheDocument()
  })

  it('excludes a scheduled Task (has timebox_date) from the Task backlog', async () => {
    mockLists([{ ...baseTask, id: 2, title: 'Scheduled task', timebox_date: '2026-07-21' }], [])
    renderPage()
    await waitFor(() => expect(screen.getByText('Task Belum Dijadwalkan (0)')).toBeInTheDocument())
    expect(screen.queryByText('Scheduled task')).not.toBeInTheDocument()
  })

  it('excludes a scheduled Activity (has timebox_date) from the Activity backlog', async () => {
    mockLists([], [{ ...baseActivity, id: 2, title: 'Scheduled activity', timebox_date: '2026-07-21' }])
    renderPage()
    await waitFor(() => expect(screen.getByText('Activity Belum Dijadwalkan (0)')).toBeInTheDocument())
    expect(screen.queryByText('Scheduled activity')).not.toBeInTheDocument()
  })

  it('excludes done and archived Tasks/Activities from both backlog sections', async () => {
    mockLists(
      [
        { ...baseTask, id: 3, title: 'Done task', status: 'done' },
        { ...baseTask, id: 4, title: 'Archived task', status: 'archived' },
      ],
      [
        { ...baseActivity, id: 3, title: 'Done activity', status: 'done' },
        { ...baseActivity, id: 4, title: 'Archived activity', status: 'archived' },
      ],
    )
    renderPage()
    await waitFor(() => expect(screen.getByText('Task Belum Dijadwalkan (0)')).toBeInTheDocument())
    expect(screen.getByText('Activity Belum Dijadwalkan (0)')).toBeInTheDocument()
    expect(screen.queryByText('Done task')).not.toBeInTheDocument()
    expect(screen.queryByText('Archived task')).not.toBeInTheDocument()
    expect(screen.queryByText('Done activity')).not.toBeInTheDocument()
    expect(screen.queryByText('Archived activity')).not.toBeInTheDocument()
  })

  it('requests Task and Activity backlog lists scoped to the current module (Ardspace)', async () => {
    mockLists([], [])
    renderPage('ardspace')
    await waitFor(() => expect(tasksApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'ardspace' }),
      expect.anything(),
    ))
    expect(activitiesApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'ardspace' }),
      expect.anything(),
    )
  })

  it('shows an independent empty state per section when both are empty', async () => {
    mockLists([], [])
    renderPage()
    await waitFor(() => expect(screen.getByText('Tidak ada backlog task')).toBeInTheDocument())
    expect(screen.getByText('Tidak ada backlog activity')).toBeInTheDocument()
  })

  it('shows an independent error state per section when one list fails', async () => {
    vi.mocked(tasksApi.list).mockRejectedValue(new Error('task list failed'))
    vi.mocked(activitiesApi.list).mockImplementation(({ status } = {}) => {
      const filtered = status ? [baseActivity].filter(a => a.status === status) : [baseActivity]
      return Promise.resolve({ activities: filtered })
    })
    renderPage()
    await waitFor(() => expect(screen.getByText('task list failed')).toBeInTheDocument())
    expect(screen.getByText('Unscheduled activity')).toBeInTheDocument()
  })

  it('does not duplicate an item between the backlog and the scheduled section', async () => {
    const scheduledTask: Task = { ...baseTask, id: 5, title: 'Today scheduled task', timebox_date: '2026-07-20' }
    vi.mocked(commandDayApi.get).mockResolvedValue({
      ...emptyDay,
      timeboxes: [{ ...scheduledTask, entity_type: 'task' as const }],
    })
    mockLists([scheduledTask], [])
    renderPage()
    await waitFor(() => expect(screen.getByText('Terjadwal (1)')).toBeInTheDocument())
    expect(screen.getByText('Task Belum Dijadwalkan (0)')).toBeInTheDocument()
    expect(screen.getAllByText('Today scheduled task')).toHaveLength(1)
  })
})
