import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { LoginPage } from './LoginPage'
import { ApiError } from '../../api/client'

vi.mock('../../api/auth', () => ({
  login: vi.fn(),
}))

import * as auth from '../../api/auth'

function renderLogin(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <LoginPage />
    </MemoryRouter>,
  )
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    delete (window as unknown as { location: unknown }).location
    ;(window as unknown as { location: { href: string } }).location = { href: '' }
  })

  it('renders username and password fields', () => {
    renderLogin()
    expect(screen.getByLabelText('Username')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
  })

  it('shows loading state while submitting', async () => {
    vi.mocked(auth.login).mockImplementation(() => new Promise(() => {}))
    renderLogin()
    await userEvent.type(screen.getByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'secret')
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
    expect(screen.getByRole('button', { name: 'Masuk' })).toBeDisabled()
  })

  it('shows invalid-credential error on 401', async () => {
    vi.mocked(auth.login).mockRejectedValue(new ApiError(401, 'Username atau password salah.'))
    renderLogin()
    await userEvent.type(screen.getByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'wrong')
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Username atau password salah.')
  })

  it('shows generic error on server failure', async () => {
    vi.mocked(auth.login).mockRejectedValue(new Error('boom'))
    renderLogin()
    await userEvent.type(screen.getByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'secret')
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Terjadi kesalahan. Silakan coba lagi.')
  })

  it('redirects to safe next path on success', async () => {
    vi.mocked(auth.login).mockResolvedValue({ csrf_token: 'x', user: { id: 1, username: 'alice' } })
    renderLogin('/login?next=%2Fapp%2Fworkspace%2Freport')
    await userEvent.type(screen.getByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'secret')
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
    await waitFor(() => expect(window.location.href).toBe('/app/workspace/report'))
  })

  it('falls back to /app for an unsafe next path', async () => {
    vi.mocked(auth.login).mockResolvedValue({ csrf_token: 'x', user: { id: 1, username: 'alice' } })
    renderLogin('/login?next=https%3A%2F%2Fattacker.example')
    await userEvent.type(screen.getByLabelText('Username'), 'alice')
    await userEvent.type(screen.getByLabelText('Password'), 'secret')
    await userEvent.click(screen.getByRole('button', { name: 'Masuk' }))
    await waitFor(() => expect(window.location.href).toBe('/app'))
  })
})
