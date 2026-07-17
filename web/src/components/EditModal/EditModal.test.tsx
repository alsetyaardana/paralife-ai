import { createRef } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { EditModal, type EditModalHandle } from './EditModal'

function renderModal(props: Partial<React.ComponentProps<typeof EditModal>> = {}) {
  const onClose = vi.fn()
  const utils = render(
    <EditModal open title="Edit Task" isDirty={false} onClose={onClose} {...props}>
      <input aria-label="Judul" defaultValue="" />
      <button type="button">Simpan</button>
    </EditModal>,
  )
  return { onClose, ...utils }
}

describe('EditModal', () => {
  it('does not render when closed', () => {
    render(
      <EditModal open={false} title="Edit Task" isDirty={false} onClose={vi.fn()}>
        <div>Body</div>
      </EditModal>,
    )
    expect(screen.queryByText('Body')).not.toBeInTheDocument()
  })

  it('renders with dialog semantics and an accessible title', () => {
    renderModal()
    const dialog = screen.getByRole('dialog', { name: 'Edit Task' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAttribute('data-editor-layout', 'viewport')
  })

  it('closes immediately on Escape when there are no unsaved changes', async () => {
    const user = userEvent.setup()
    const { onClose } = renderModal({ isDirty: false })
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('shows an unsaved-changes confirmation on Escape when dirty, without closing', async () => {
    const user = userEvent.setup()
    const { onClose } = renderModal({ isDirty: true })
    await user.keyboard('{Escape}')
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByText('Perubahan belum disimpan. Tutup tanpa menyimpan?')).toBeInTheDocument()
  })

  it('stays open when "Tetap Mengedit" is chosen', async () => {
    const user = userEvent.setup()
    const { onClose } = renderModal({ isDirty: true })
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Tetap Mengedit' }))
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.queryByText('Perubahan belum disimpan. Tutup tanpa menyimpan?')).not.toBeInTheDocument()
  })

  it('closes without saving when confirmed', async () => {
    const user = userEvent.setup()
    const { onClose } = renderModal({ isDirty: true })
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Tutup Tanpa Menyimpan' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('clicking the close (X) button attempts close the same way as Escape', async () => {
    const user = userEvent.setup()
    const { onClose } = renderModal({ isDirty: true })
    await user.click(screen.getByRole('button', { name: 'Tutup' }))
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByText('Perubahan belum disimpan. Tutup tanpa menyimpan?')).toBeInTheDocument()
  })

  it('closes immediately via the close (X) button when clean', async () => {
    const user = userEvent.setup()
    const { onClose } = renderModal({ isDirty: false })
    await user.click(screen.getByRole('button', { name: 'Tutup' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('moves focus into the modal when opened', async () => {
    renderModal()
    await screen.findByRole('dialog')
    expect(document.activeElement).toHaveAccessibleName('Judul')
  })

  it('exposes requestClose via ref so a form Cancel button shares the same unsaved-changes gate', async () => {
    const ref = createRef<EditModalHandle>()
    const onClose = vi.fn()
    render(
      <EditModal ref={ref} open title="Edit Task" isDirty={true} onClose={onClose}>
        <div>Body</div>
      </EditModal>,
    )
    act(() => { ref.current?.requestClose() })
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByText('Perubahan belum disimpan. Tutup tanpa menyimpan?')).toBeInTheDocument()
  })
})
