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
  title: 'Unscheduled task', notes: '', outcome: '', quadrant: 'Q2', status: 'todo', progress: 0,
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

// tasksApi.list / activitiesApi.list are called twice by TimeboxPage: once
// per status ('todo', 'doing') for the backlog sections, and once unfiltered
// (range query with date_from/date_to, no status) for the range-aware
// Terjadwal section. This helper replicates both call shapes against the
// same in-memory fixture list.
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
    // The Terjadwal (range) section and the Task Belum Dijadwalkan (backlog)
    // section both depend on tasksApi.list and therefore both fail
    // independently — each must render its own distinct error state rather
    // than colliding on identical text.
    await waitFor(() => expect(screen.getByText('task list failed')).toBeInTheDocument())
    expect(screen.getByText('Gagal memuat item terjadwal: task list failed')).toBeInTheDocument()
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

describe('TimeboxPage range-aware Terjadwal section', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(commandDayApi.get).mockResolvedValue(emptyDay)
  })

  it('shows an item whose range (timebox_date..deadline) covers the selected day, even when timebox_date is earlier', async () => {
    const rangedTask: Task = {
      ...baseTask, id: 10, title: 'Ranged task', timebox_date: '2026-07-18', deadline: '2026-07-22',
    }
    mockLists([rangedTask], [])
    renderPage()
    await waitFor(() => expect(screen.getByText('Terjadwal (1)')).toBeInTheDocument())
    expect(screen.getByText('Ranged task')).toBeInTheDocument()
  })

  it('shows an item with only timebox_date (no deadline) only on that exact day', async () => {
    const exactTask: Task = {
      ...baseTask, id: 11, title: 'Exact day task', timebox_date: '2026-07-20', deadline: null,
    }
    mockLists([exactTask], [])
    renderPage()
    await waitFor(() => expect(screen.getByText('Terjadwal (1)')).toBeInTheDocument())
    expect(screen.getByText('Exact day task')).toBeInTheDocument()
  })

  it('excludes an item whose range does not cover the selected day', async () => {
    const outOfRangeTask: Task = {
      ...baseTask, id: 12, title: 'Out of range task', timebox_date: '2026-07-10', deadline: '2026-07-15',
    }
    mockLists([outOfRangeTask], [])
    renderPage()
    await waitFor(() => expect(screen.getByText('Terjadwal (0)')).toBeInTheDocument())
    expect(screen.queryByText('Out of range task')).not.toBeInTheDocument()
  })

  it('excludes done/archived items even when their range covers the selected day', async () => {
    const doneRanged: Task = {
      ...baseTask, id: 13, title: 'Done ranged task', status: 'done', timebox_date: '2026-07-18', deadline: '2026-07-22',
    }
    const archivedRanged: Activity = {
      ...baseActivity, id: 14, title: 'Archived ranged activity', status: 'archived', timebox_date: '2026-07-18', deadline: '2026-07-22',
    }
    mockLists([doneRanged], [archivedRanged])
    renderPage()
    await waitFor(() => expect(screen.getByText('Terjadwal (0)')).toBeInTheDocument())
    expect(screen.queryByText('Done ranged task')).not.toBeInTheDocument()
    expect(screen.queryByText('Archived ranged activity')).not.toBeInTheDocument()
  })

  it('shows a ranged Activity alongside a ranged Task, sorted by timebox_start', async () => {
    const rangedTask: Task = {
      ...baseTask, id: 15, title: 'Later task', timebox_date: '2026-07-19', deadline: '2026-07-21', timebox_start: '14:00',
    }
    const rangedActivity: Activity = {
      ...baseActivity, id: 16, title: 'Earlier activity', timebox_date: '2026-07-18', deadline: '2026-07-25', timebox_start: '09:00',
    }
    mockLists([rangedTask], [rangedActivity])
    renderPage()
    await waitFor(() => expect(screen.getByText('Terjadwal (2)')).toBeInTheDocument())
    const rows = screen.getAllByText(/Later task|Earlier activity/)
    expect(rows[0]).toHaveTextContent('Earlier activity')
    expect(rows[1]).toHaveTextContent('Later task')
  })
})
