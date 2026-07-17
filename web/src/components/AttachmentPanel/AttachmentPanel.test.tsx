import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { attachmentsApi, type Attachment } from '../../api/attachments'
import { ToastProvider } from '../Toast/Toast'
import { AttachmentPanel } from './AttachmentPanel'

vi.mock('../../api/attachments', () => ({
  attachmentsApi: {
    list: vi.fn(),
    upload: vi.fn(),
    delete: vi.fn(),
  },
}))

const attachment: Attachment = {
  id: 'file-1',
  entity_type: 'task',
  entity_id: 7,
  original_name: 'evidence.txt',
  mime_type: 'text/plain',
  file_size: 8,
  previewable: true,
  preview_url: '/api/attachments/file-1/preview',
  download_url: '/api/attachments/file-1/download',
  created_at: '2026-07-17T00:00:00',
}

describe('AttachmentPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(attachmentsApi.list).mockResolvedValue([attachment])
    vi.mocked(attachmentsApi.upload).mockResolvedValue(attachment)
    vi.mocked(attachmentsApi.delete).mockResolvedValue({ ok: true })
  })

  it('lists authenticated attachment actions and refreshes after upload', async () => {
    const user = userEvent.setup()
    render(
      <ToastProvider>
        <AttachmentPanel entityType="task" entityId={7} />
      </ToastProvider>,
    )
    expect(await screen.findByText('evidence.txt')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Preview/ })).toHaveAttribute(
      'href',
      '/api/attachments/file-1/preview',
    )
    expect(screen.getByRole('link', { name: /Unduh/ })).toHaveAttribute(
      'href',
      '/api/attachments/file-1/download',
    )

    const fileInput = document.querySelector<HTMLInputElement>('input[type="file"]')
    expect(fileInput).not.toBeNull()
    await user.upload(fileInput!, new File(['new file'], 'new.txt', { type: 'text/plain' }))
    await waitFor(() => expect(attachmentsApi.upload).toHaveBeenCalledWith(
      'task',
      7,
      expect.objectContaining({ name: 'new.txt' }),
    ))
    await waitFor(() => expect(attachmentsApi.list).toHaveBeenCalledTimes(2))
  })

  it('requires an explicit confirmation before deleting and refreshes afterward', async () => {
    const user = userEvent.setup()
    render(
      <ToastProvider>
        <AttachmentPanel entityType="task" entityId={7} />
      </ToastProvider>,
    )
    await screen.findByText('evidence.txt')
    await user.click(screen.getByRole('button', { name: 'Hapus' }))
    expect(attachmentsApi.delete).not.toHaveBeenCalled()
    expect(screen.getByRole('group', { name: 'Konfirmasi hapus evidence.txt' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ya, Hapus' }))
    await waitFor(() => expect(attachmentsApi.delete).toHaveBeenCalledWith('file-1'))
    await waitFor(() => expect(attachmentsApi.list).toHaveBeenCalledTimes(2))
  })
})
