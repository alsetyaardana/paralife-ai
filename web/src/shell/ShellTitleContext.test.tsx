import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { ShellTitleProvider, usePageTitle } from './ShellTitleContext'

const contracts: Record<string, [string, string?]> = {
  '/ardnotes': ['Ardnotes'],
  '/notes': ['Ardnotes', 'Notes — Ardnotes'],
  '/blog': ['Ardnotes', 'Blog — Ardnotes'],
  '/notes/new': ['Ardnotes', 'Tambah Catatan — Ardnotes'],
  '/blog/new': ['Ardnotes', 'Tambah Artikel — Ardnotes'],
  '/workbook': ['Workbook'],
  '/settings': ['Settings'],
  '/tools': ['Tools'],
}

function TitledRoute({ path }: { path: string }) {
  const [shell, documentTitle] = contracts[path]
  usePageTitle(shell, undefined, documentTitle)
  const navigate = useNavigate()
  return <><span>{path}</span><button onClick={() => navigate('/tools')}>tools</button><button onClick={() => navigate(-1)}>back</button><button onClick={() => navigate(1)}>forward</button></>
}

function renderAt(entries: string[], index = entries.length - 1) {
  return render(
    <MemoryRouter initialEntries={entries} initialIndex={index}>
      <ShellTitleProvider><Routes>{Object.keys(contracts).map(path => <Route key={path} path={path} element={<TitledRoute path={path} />} />)}</Routes></ShellTitleProvider>
    </MemoryRouter>,
  )
}

afterEach(() => { document.title = 'Paralife' })

describe('route-aware document titles', () => {
  it.each(Object.entries(contracts))('sets %s on direct render', async (path, [shell, specific]) => {
    renderAt([path])
    await waitFor(() => expect(document.title).toBe(`${specific ?? shell} — Paralife`))
    expect(document.title).not.toMatch(/undefined|Invalid Date/)
  })

  it('updates on navigation, Back, and Forward without retaining a stale title', async () => {
    const user = userEvent.setup()
    renderAt(['/notes'])
    await waitFor(() => expect(document.title).toBe('Notes — Ardnotes — Paralife'))
    await user.click(screen.getByRole('button', { name: 'tools' }))
    await waitFor(() => expect(document.title).toBe('Tools — Paralife'))
    await user.click(screen.getByRole('button', { name: 'back' }))
    await waitFor(() => expect(document.title).toBe('Notes — Ardnotes — Paralife'))
    await user.click(screen.getByRole('button', { name: 'forward' }))
    await waitFor(() => expect(document.title).toBe('Tools — Paralife'))
  })

  it('cleans up to the safe base title when the titled route unmounts', async () => {
    const view = renderAt(['/settings'])
    await waitFor(() => expect(document.title).toBe('Settings — Paralife'))
    view.unmount()
    expect(document.title).toBe('Paralife')
  })
})
