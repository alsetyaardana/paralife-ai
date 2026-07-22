import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { projectsApi, categoriesApi, type Project } from '../../../api/workspace'
import { ModuleContext, type WorkspaceModule } from '../ModuleContext'
import { ProjectForm } from './ProjectForm'

vi.mock('../../../api/workspace', async () => {
  const actual = await vi.importActual<typeof import('../../../api/workspace')>('../../../api/workspace')
  return { ...actual, projectsApi: { ...actual.projectsApi, create: vi.fn(), update: vi.fn() }, categoriesApi: { ...actual.categoriesApi, list: vi.fn() } }
})

function renderForm(module: WorkspaceModule, initial?: Project) {
  return render(
    <ModuleContext.Provider value={module}>
      <ProjectForm initial={initial} onSuccess={vi.fn()} onCancel={vi.fn()} />
    </ModuleContext.Provider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(categoriesApi.list).mockResolvedValue({ categories: [] })
  vi.mocked(projectsApi.create).mockResolvedValue({} as Project)
  vi.mocked(projectsApi.update).mockResolvedValue({} as Project)
})

describe('ProjectForm module contract', () => {
  it.each(['workspace', 'ardspace'] as const)('creates in the %s route module', async module => {
    const user = userEvent.setup()
    renderForm(module)
    await user.type(screen.getByPlaceholderText('Nama proyek'), `${module} project`)
    await user.click(screen.getByRole('button', { name: 'Tambah Proyek' }))

    await waitFor(() => expect(projectsApi.create).toHaveBeenCalledWith(expect.objectContaining({ module, name: `${module} project` })))
  })

  it('keeps the persisted module when editing even if route context differs', async () => {
    const project: Project = { id: 7, module: 'ardspace', category_id: null, name: 'Personal', description: '', deadline: null, status: 'active', sort_order: 0, tasks: [], created_at: '', updated_at: '' }
    const user = userEvent.setup()
    renderForm('workspace', project)
    await user.clear(screen.getByPlaceholderText('Nama proyek'))
    await user.type(screen.getByPlaceholderText('Nama proyek'), 'Personal edited')
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    await waitFor(() => expect(projectsApi.update).toHaveBeenCalledWith(7, expect.objectContaining({ module: 'ardspace' })))
  })
})
