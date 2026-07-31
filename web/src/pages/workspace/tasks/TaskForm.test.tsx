import { render, screen, waitFor, fireEvent } from '@testing-library/react'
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
  title: 'Review deck', notes: '', outcome: null, quadrant: 'Q2', status: 'todo', progress: 0, deadline: null,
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

describe('TaskForm project hydration on edit', () => {
  const existingTask: Task = {
    ...created,
    id: 5, project_id: 1, project_name: 'Launch Project', title: 'Ship the deck',
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(projectsApi.options).mockResolvedValue({
      items: [{ id: 1, name: 'Launch Project' }, { id: 2, name: 'Other Project' }],
      page: 1,
      page_size: 20,
      total: 2,
      total_pages: 1,
      has_more: false,
    })
  })

  it('shows the existing Project as selected immediately, without opening the dropdown', () => {
    render(
      <TaskForm
        projects={projects}
        initial={existingTask}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    const combo = screen.getByRole('combobox', { name: 'Proyek' })
    expect(combo).toHaveValue('Launch Project')
    expect(combo).toHaveAttribute('aria-expanded', 'false')
    expect(projectsApi.options).not.toHaveBeenCalled()
  })

  it('preserves project_id on save when the Project is left untouched', async () => {
    vi.mocked(tasksApi.update).mockResolvedValue(existingTask)
    const user = userEvent.setup()
    render(
      <TaskForm
        projects={projects}
        initial={existingTask}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(tasksApi.update).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ project_id: 1 }),
    ))
  })

  it('opening the dropdown then Cancel does not clear the selection', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    render(
      <TaskForm
        projects={projects}
        initial={existingTask}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={onCancel}
      />,
    )
    const combo = screen.getByRole('combobox', { name: 'Proyek' })
    await user.click(combo)
    expect(combo).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(combo).toHaveValue('Launch Project')
    await user.click(screen.getByRole('button', { name: 'Batal' }))
    expect(onCancel).toHaveBeenCalled()
  })

  it('sends the new project_id when the Project is changed', async () => {
    vi.mocked(tasksApi.update).mockResolvedValue({ ...existingTask, project_id: 2, project_name: 'Other Project' })
    const user = userEvent.setup()
    render(
      <TaskForm
        projects={projects}
        initial={existingTask}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('combobox', { name: 'Proyek' }))
    expect(await screen.findByRole('option', { name: 'Other Project' })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Other Project' }))
    expect(screen.getByRole('combobox', { name: 'Proyek' })).toHaveValue('Other Project')

    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(tasksApi.update).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ project_id: 2 }),
    ))
  })

  it('renders an archived-but-linked Project as the selected value, requesting archived options only in edit mode', async () => {
    const archivedLinkedTask: Task = { ...existingTask, project_id: 3, project_name: 'Retired Project' }
    const user = userEvent.setup()
    render(
      <TaskForm
        projects={projects}
        initial={archivedLinkedTask}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    const combo = screen.getByRole('combobox', { name: 'Proyek' })
    expect(combo).toHaveValue('Retired Project')

    await user.click(combo)
    await waitFor(() => expect(projectsApi.options).toHaveBeenCalledWith(
      expect.objectContaining({ include_archived: true }),
      expect.anything(),
    ))
  })

  it('requests only active options (include_archived=false) when creating a new Task', async () => {
    const user = userEvent.setup()
    render(
      <TaskForm
        projects={projects}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('combobox', { name: 'Proyek' }))
    await waitFor(() => expect(projectsApi.options).toHaveBeenCalledWith(
      expect.objectContaining({ include_archived: false }),
      expect.anything(),
    ))
  })

  it('keeps Project options module-scoped to Ardspace when editing an Ardspace Task', async () => {
    const ardTask: Task = { ...existingTask, module: 'ardspace' }
    const user = userEvent.setup()
    render(
      <ModuleContext.Provider value="ardspace">
        <TaskForm
          projects={projects}
          initial={ardTask}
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
  })

  it('still requires selecting a Project when creating a new Task', async () => {
    const user = userEvent.setup()
    render(
      <TaskForm
        projects={[]}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    await user.type(screen.getByPlaceholderText('Judul task'), 'No project yet')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    expect(await screen.findByText('Proyek wajib dipilih')).toBeInTheDocument()
    expect(tasksApi.create).not.toHaveBeenCalled()
  })
})

describe('TaskForm Start Date autofill', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(projectsApi.options).mockResolvedValue({
      items: [{ id: 1, name: 'Launch Project' }],
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
      has_more: false,
    })
  })

  it('autofills End Date when Start Date is changed again on an existing item that already had a Start Date, as long as End Date is still empty', () => {
    const existingTask: Task = { ...created, id: 5, timebox_date: '2026-07-15', deadline: null }
    render(
      <TaskForm
        projects={projects}
        initial={existingTask}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    const dateInputs = document.querySelectorAll('input[type="date"]')
    const startInput = dateInputs[0] as HTMLInputElement
    const endInput = dateInputs[1] as HTMLInputElement
    expect(startInput).toHaveValue('2026-07-15')
    expect(endInput).toHaveValue('')

    fireEvent.change(startInput, { target: { value: '2026-07-20' } })

    expect(startInput).toHaveValue('2026-07-20')
    expect(endInput).toHaveValue('2026-07-20')
  })
})

describe('TaskForm outcome field', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(projectsApi.options).mockResolvedValue({
      items: [{ id: 1, name: 'Launch Project' }],
      page: 1,
      page_size: 20,
      total: 1,
      total_pages: 1,
      has_more: false,
    })
  })

  it('renders Catatan and Hasil as separate fields', () => {
    render(
      <TaskForm
        projects={projects}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    expect(screen.getByPlaceholderText('Catatan (opsional)')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Hasil yang dicapai (opsional)')).toBeInTheDocument()
  })

  it('sends outcome as null when left empty on create', async () => {
    vi.mocked(tasksApi.create).mockResolvedValue(created)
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
    await waitFor(() => expect(tasksApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: null }),
    ))
  })

  it('sends the typed outcome text on create', async () => {
    vi.mocked(tasksApi.create).mockResolvedValue({ ...created, outcome: 'Deliverable shipped' })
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
    await user.type(screen.getByPlaceholderText('Hasil yang dicapai (opsional)'), 'Deliverable shipped')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(tasksApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'Deliverable shipped' }),
    ))
  })

  it('preloads existing outcome text when editing and preserves it if untouched', async () => {
    const existingTask: Task = { ...created, id: 5, outcome: 'Already done' }
    vi.mocked(tasksApi.update).mockResolvedValue(existingTask)
    const user = userEvent.setup()
    render(
      <TaskForm
        projects={projects}
        initial={existingTask}
        saveAndClose
        onSuccess={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    expect(screen.getByPlaceholderText('Hasil yang dicapai (opsional)')).toHaveValue('Already done')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))
    await waitFor(() => expect(tasksApi.update).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ outcome: 'Already done' }),
    ))
  })
})
