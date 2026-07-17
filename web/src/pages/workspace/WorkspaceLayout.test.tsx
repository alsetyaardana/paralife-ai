import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { WorkspaceLayout } from './WorkspaceLayout'
import { ArdspaceLayout } from './ArdspaceLayout'

describe('WorkspaceLayout navigation (M2/M4)', () => {
  it('shows a single "Task & Activity" tab (not separate Tasks/Activities) and a Report tab (M4)', () => {
    render(
      <MemoryRouter initialEntries={['/app/workspace']}>
        <Routes>
          <Route path="/app/workspace" element={<WorkspaceLayout />}>
            <Route index element={<div>overview placeholder</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    const tabs = screen.getAllByRole('tab').map(t => t.textContent)
    expect(tabs).toContain('Task & Activity')
    expect(tabs).toContain('Report')
    expect(tabs).not.toContain('Task')
    expect(tabs).not.toContain('Aktivitas')
    expect(tabs).not.toContain('Tasks')
    expect(tabs).not.toContain('Activities')
  })

  it('keeps every Workspace tab inside the Workspace route base', () => {
    render(
      <MemoryRouter initialEntries={['/app/workspace/items']}>
        <Routes>
          <Route path="/app/workspace" element={<WorkspaceLayout />}>
            <Route path="items" element={<div>items</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    const hrefs = screen.getAllByRole('tab').map(tab => tab.getAttribute('href'))
    expect(hrefs).toHaveLength(6)
    expect(hrefs.every(href => href?.startsWith('/app/workspace'))).toBe(true)
    expect(hrefs.some(href => href?.startsWith('/app/ardspace'))).toBe(false)
  })

  it('keeps every Ardspace tab inside the Ardspace route base', () => {
    render(
      <MemoryRouter initialEntries={['/app/ardspace/items']}>
        <Routes>
          <Route path="/app/ardspace" element={<ArdspaceLayout />}>
            <Route path="items" element={<div>items</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )
    const navigation = screen.getByRole('tablist', { name: 'Ardspace navigation' })
    const hrefs = within(navigation).getAllByRole('tab').map(tab => tab.getAttribute('href'))
    expect(hrefs).toHaveLength(6)
    expect(hrefs.every(href => href?.startsWith('/app/ardspace'))).toBe(true)
    expect(hrefs.some(href => href?.startsWith('/app/workspace'))).toBe(false)
  })
})
