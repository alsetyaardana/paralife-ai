import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TaskForm } from './TaskForm'
import { projectsApi, tasksApi, type Project, type Task } from '../../../api/workspace'
import { ModuleContext } from '../ModuleContext'

vi.mock('../../../api/workspace', async () => {
  const actual = await vi.importActual<typeof import('../../../api/workspace')>('../../../api/workspace')
  return {
    ...actual,
    tasksApi: { create: vi.fn(), update: vi.fn() },
    projectsApi: { ...actual.projectsApi, options: vi.fn() },
  }
})

const projects: Project[] = [
  { id: 1, module: 'workspace', category_id: null, name: 'Launch Project', description: '', deadline: null, status: 'active', sort_order: 0, tasks: [], created_at: '', updated_at: '' },
]

const created: Task = {
  id: 42, project_id: 1, project_name: 'Launch Project', module: 'workspace', activity_type: 'task',
  title: 'Review deck', notes: '', quadrant: 'Q2', status: 'todo', progress: 0, deadline: null,
  timebox_date: null, timebox_start: null, timebox_end: null, estimate_minutes: 0, actual_minutes: 0,
  original_scheduled_date: null, deferred_at: null, rescheduled_date: null, completed_at: null,
  created_at: '', updated_at: '',
}

describe('TaskForm save failure', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(projectsApi.options).mockResolvedValue({
      items: [{ id: 9, name: 'Personal Project' }],
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
      has_more: false,
    })
  })

  it('keeps the modal open, preserves input, and shows the error when Save fails', async () => {
    vi.mocked(tasksApi.create).mockRejectedValueOnce(new Error('network down'))
    const user = userEvent.setup()
    const onSuccess = vi.fn()
    render(
      <TaskForm
        projects={projects}
        saveAndClose
        onSuccess={onSuccess}
        onCancel={vi.fn()}
      />,
    )

    await user.type(screen.getByPlaceholderText('Judul task'), 'Review pipeline')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    expect(await screen.findByText('network down')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Judul task')).toHaveValue('Review pipeline')
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it('retries successfully after a failed Save without creating a duplicate', async () => {
    vi.mocked(tasksApi.create)
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(created)
    const user = userEvent.setup()
    render(
      <TaskForm
        projects={projects}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    await user.type(screen.getByPlaceholderText('Judul task'), 'Review pipeline')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await screen.findByText('network down')

    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(tasksApi.create).toHaveBeenCalledTimes(2))
    expect(screen.queryByText('network down')).not.toBeInTheDocument()
  })

  it('does not duplicate-create when Simpan is clicked again after a successful save', async () => {
    vi.mocked(tasksApi.create).mockResolvedValue(created)
    vi.mocked(tasksApi.update).mockResolvedValue(created)
    const user = userEvent.setup()
    render(
      <TaskForm
        projects={projects}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    await user.type(screen.getByPlaceholderText('Judul task'), 'Review pipeline')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(tasksApi.create).toHaveBeenCalledTimes(1))

    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(tasksApi.update).toHaveBeenCalledTimes(1))
    expect(tasksApi.create).toHaveBeenCalledTimes(1)
  })

  it('uses Ardspace project options and asserts module on save', async () => {
    vi.mocked(tasksApi.create).mockResolvedValue({ ...created, id: 77, project_id: 9, module: 'ardspace' })
    const user = userEvent.setup()
    const ardProjects: Project[] = [
      { ...projects[0], id: 9, module: 'ardspace', name: 'Personal Project' },
    ]
    render(
      <ModuleContext.Provider value="ardspace">
        <TaskForm
          projects={ardProjects}
          saveAndClose
          onSuccess={vi.fn()}
          onCancel={vi.fn()}
        />
      </ModuleContext.Provider>,
    )

    await user.click(screen.getByRole('combobox', { name: 'Proyek' }))
    await waitFor(() => expect(projectsApi.options).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'ardspace' }),
      expect.anything(),
    ))

    await user.type(screen.getByPlaceholderText('Judul task'), 'Personal boundary')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(tasksApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'ardspace', project_id: 9 }),
    ))
  })
})
