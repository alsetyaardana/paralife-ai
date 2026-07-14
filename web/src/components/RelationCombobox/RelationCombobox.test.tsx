import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RelationCombobox } from './RelationCombobox'
import type { RelationOptionsResponse } from '../../api/workspace'

function page(items: { id: number; name: string }[], hasMore = false, pageNum = 1): RelationOptionsResponse {
  return { items, page: pageNum, page_size: 20, total: items.length, total_pages: hasMore ? pageNum + 1 : pageNum, has_more: hasMore }
}

describe('RelationCombobox', () => {
  it('does not fetch before the dropdown is opened', () => {
    const fetchPage = vi.fn().mockResolvedValue(page([]))
    render(<RelationCombobox value="" onChange={vi.fn()} fetchPage={fetchPage} aria-label="Proyek" />)
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('fetches page 1 with the default page size when opened', async () => {
    const user = userEvent.setup()
    const fetchPage = vi.fn().mockResolvedValue(page([{ id: 1, name: 'Laut Jaya' }]))
    render(<RelationCombobox value="" onChange={vi.fn()} fetchPage={fetchPage} aria-label="Proyek" />)
    await user.click(screen.getByRole('combobox'))
    await waitFor(() => expect(fetchPage).toHaveBeenCalledWith({ search: '', page: 1, page_size: 20 }, expect.anything()))
    expect(await screen.findByRole('option', { name: 'Laut Jaya' })).toBeInTheDocument()
  })

  it('respects a custom page size', async () => {
    const user = userEvent.setup()
    const fetchPage = vi.fn().mockResolvedValue(page([]))
    render(<RelationCombobox value="" onChange={vi.fn()} fetchPage={fetchPage} pageSize={5} aria-label="Proyek" />)
    await user.click(screen.getByRole('combobox'))
    await waitFor(() => expect(fetchPage).toHaveBeenCalledWith({ search: '', page: 1, page_size: 5 }, expect.anything()))
  })

  it('sends a debounced server-side search query and resets to page 1', async () => {
    const user = userEvent.setup()
    const fetchPage = vi.fn().mockResolvedValue(page([{ id: 2, name: 'Paralife' }]))
    render(<RelationCombobox value="" onChange={vi.fn()} fetchPage={fetchPage} aria-label="Proyek" />)
    await user.click(screen.getByRole('combobox'))
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1))
    await user.type(screen.getByRole('combobox'), 'para')
    // Still within the ~300ms debounce window right after typing.
    expect(fetchPage).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2))
    expect(fetchPage).toHaveBeenLastCalledWith({ search: 'para', page: 1, page_size: 20 }, expect.anything())
  })

  it('ignores a stale response that resolves after a newer query', async () => {
    const user = userEvent.setup()
    let resolveFirst!: (v: RelationOptionsResponse) => void
    const fetchPage = vi.fn()
      .mockImplementationOnce(() => new Promise((res) => { resolveFirst = res }))
      .mockResolvedValueOnce(page([{ id: 9, name: 'Fresh Result' }]))
    render(<RelationCombobox value="" onChange={vi.fn()} fetchPage={fetchPage} aria-label="Proyek" />)
    await user.click(screen.getByRole('combobox'))
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1))
    // Force a second load before the first resolves (simulates typing fast).
    await user.type(screen.getByRole('combobox'), 'x')
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2), { timeout: 1000 })
    expect(await screen.findByRole('option', { name: 'Fresh Result' })).toBeInTheDocument()
    resolveFirst(page([{ id: 1, name: 'Stale Result' }]))
    await new Promise(r => setTimeout(r, 10))
    expect(screen.queryByRole('option', { name: 'Stale Result' })).not.toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Fresh Result' })).toBeInTheDocument()
  })

  it('loads the next page via "Muat Lebih Banyak" without duplicating options', async () => {
    const user = userEvent.setup()
    const fetchPage = vi.fn()
      .mockResolvedValueOnce(page([{ id: 1, name: 'Alpha' }], true, 1))
      .mockResolvedValueOnce(page([{ id: 2, name: 'Beta' }], false, 2))
    render(<RelationCombobox value="" onChange={vi.fn()} fetchPage={fetchPage} aria-label="Proyek" />)
    await user.click(screen.getByRole('combobox'))
    await screen.findByRole('option', { name: 'Alpha' })
    await user.click(screen.getByRole('button', { name: 'Muat Lebih Banyak' }))
    await waitFor(() => expect(fetchPage).toHaveBeenLastCalledWith({ search: '', page: 2, page_size: 20 }, expect.anything()))
    expect(await screen.findByRole('option', { name: 'Beta' })).toBeInTheDocument()
    expect(screen.getAllByRole('option', { name: 'Alpha' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Muat Lebih Banyak' })).not.toBeInTheDocument()
  })

  it('shows the selected existing value via the hydration label without fetching a detail', () => {
    const fetchPage = vi.fn().mockResolvedValue(page([]))
    render(<RelationCombobox value="42" selectedLabel="Launch Project" onChange={vi.fn()} fetchPage={fetchPage} aria-label="Proyek" />)
    expect(screen.getByRole('combobox')).toHaveValue('Launch Project')
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('shows a loading state while fetching', async () => {
    const user = userEvent.setup()
    const fetchPage = vi.fn().mockReturnValue(new Promise(() => {}))
    render(<RelationCombobox value="" onChange={vi.fn()} fetchPage={fetchPage} aria-label="Proyek" />)
    await user.click(screen.getByRole('combobox'))
    expect(await screen.findByText('Memuat...')).toBeInTheDocument()
  })

  it('shows an empty state when there are no results', async () => {
    const user = userEvent.setup()
    const fetchPage = vi.fn().mockResolvedValue(page([]))
    render(<RelationCombobox value="" onChange={vi.fn()} fetchPage={fetchPage} aria-label="Proyek" />)
    await user.click(screen.getByRole('combobox'))
    expect(await screen.findByText('Tidak ada hasil')).toBeInTheDocument()
  })

  it('shows an error state with a working retry', async () => {
    const user = userEvent.setup()
    const fetchPage = vi.fn()
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce(page([{ id: 1, name: 'Recovered' }]))
    render(<RelationCombobox value="" onChange={vi.fn()} fetchPage={fetchPage} aria-label="Proyek" />)
    await user.click(screen.getByRole('combobox'))
    expect(await screen.findByText('network down')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }))
    expect(await screen.findByRole('option', { name: 'Recovered' })).toBeInTheDocument()
  })

  it('supports keyboard selection with Arrow keys and Enter', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const fetchPage = vi.fn().mockResolvedValue(page([{ id: 1, name: 'Alpha' }, { id: 2, name: 'Beta' }]))
    render(<RelationCombobox value="" onChange={onChange} fetchPage={fetchPage} aria-label="Proyek" />)
    await user.click(screen.getByRole('combobox'))
    await screen.findByRole('option', { name: 'Alpha' })
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenCalledWith('2', 'Beta')
  })

  it('closes without selecting on Escape', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const fetchPage = vi.fn().mockResolvedValue(page([{ id: 1, name: 'Alpha' }]))
    render(<RelationCombobox value="" onChange={onChange} fetchPage={fetchPage} aria-label="Proyek" />)
    await user.click(screen.getByRole('combobox'))
    await screen.findByRole('option', { name: 'Alpha' })
    await user.keyboard('{Escape}')
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('option', { name: 'Alpha' })).not.toBeInTheDocument()
  })
})
