import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ActivityForm } from './ActivityForm'
import { activitiesApi, categoriesApi, type Activity } from '../../../api/workspace'

vi.mock('../../../api/workspace', async () => {
  const actual = await vi.importActual<typeof import('../../../api/workspace')>('../../../api/workspace')
  return {
    ...actual,
    activitiesApi: {
      create: vi.fn(),
      update: vi.fn(),
    },
    categoriesApi: {
      options: vi.fn(),
    },
  }
})

const categoryOptionsResponse = {
  items: [{ id: 7, name: 'Ops' }, { id: 9, name: 'Sales' }],
  page: 1, page_size: 20, total: 2, total_pages: 1, has_more: false,
}

const initialActivity: Activity = {
  id: 42,
  module: 'workspace',
  category_id: 9,
  category_name: 'Sales',
  activity_type: 'meeting',
  title: 'Follow up customer',
  notes: 'Existing notes',
  outcome: 'Existing outcome',
  quadrant: 'Q2',
  status: 'todo',
  deadline: null,
  timebox_date: null,
  timebox_start: null,
  timebox_end: null,
  estimate_minutes: 30,
  actual_minutes: 0,
  original_scheduled_date: null,
  deferred_at: null,
  rescheduled_date: null,
  completed_at: null,
  created_at: '2026-07-01T00:00:00',
  updated_at: '2026-07-01T00:00:00',
}

function categoryCombobox() {
  return screen.getByRole('combobox', { name: 'Kategori' })
}

describe('ActivityForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(categoriesApi.options).mockResolvedValue(categoryOptionsResponse)
    vi.mocked(activitiesApi.create).mockResolvedValue({ ...initialActivity, id: 99, category_id: 7, category_name: 'Ops' })
    vi.mocked(activitiesApi.update).mockResolvedValue(initialActivity)
  })

  it('renders a required Workspace category selector that lazily lists options on open', async () => {
    const user = userEvent.setup()
    render(<ActivityForm onSuccess={vi.fn()} onCancel={vi.fn()} />)

    expect(screen.getByText('Kategori').className).toContain('formLabelRequired')
    expect(categoriesApi.options).not.toHaveBeenCalled()
    await user.click(categoryCombobox())
    expect(await screen.findByRole('option', { name: 'Ops' })).toBeInTheDocument()
  })

  it('blocks submit visibly and focuses category when category is missing', async () => {
    const user = userEvent.setup()
    render(<ActivityForm onSuccess={vi.fn()} onCancel={vi.fn()} />)

    await user.type(screen.getByPlaceholderText('Judul aktivitas'), 'Review pipeline')
    await user.click(screen.getByRole('button', { name: 'Tambah Aktivitas' }))

    expect(await screen.findByText('Kategori wajib dipilih')).toBeInTheDocument()
    expect(categoryCombobox()).toHaveFocus()
    expect(activitiesApi.create).not.toHaveBeenCalled()
  })

  it('includes category_id in the create payload and calls onSuccess', async () => {
    const user = userEvent.setup()
    const onSuccess = vi.fn()
    render(<ActivityForm onSuccess={onSuccess} onCancel={vi.fn()} />)

    await user.type(screen.getByPlaceholderText('Judul aktivitas'), 'Review pipeline')
    await user.click(categoryCombobox())
    await user.click(await screen.findByRole('option', { name: 'Ops' }))
    await user.click(screen.getByRole('button', { name: 'Tambah Aktivitas' }))

    await waitFor(() => expect(activitiesApi.create).toHaveBeenCalled())
    expect(activitiesApi.create).toHaveBeenCalledWith(expect.objectContaining({
      module: 'workspace',
      title: 'Review pipeline',
      category_id: 7,
    }))
    expect(onSuccess).toHaveBeenCalled()
  })

  it('preselects and preserves the existing category when editing, without a detail fetch', async () => {
    const user = userEvent.setup()
    render(<ActivityForm initial={initialActivity} onSuccess={vi.fn()} onCancel={vi.fn()} />)

    expect(categoryCombobox()).toHaveValue('Sales')
    expect(categoriesApi.options).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Simpan' }))

    await waitFor(() => expect(activitiesApi.update).toHaveBeenCalled())
    expect(activitiesApi.update).toHaveBeenCalledWith(42, expect.objectContaining({
      category_id: 9,
      title: 'Follow up customer',
    }))
  })

  it('autofills End Date when Start Date is changed again on an existing item that already had a Start Date, as long as End Date is still empty', () => {
    const existingActivity: Activity = { ...initialActivity, timebox_date: '2026-07-15', deadline: null }
    render(<ActivityForm initial={existingActivity} onSuccess={vi.fn()} onCancel={vi.fn()} />)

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
