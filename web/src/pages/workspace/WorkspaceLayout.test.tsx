import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { WorkspaceLayout } from './WorkspaceLayout'

describe('WorkspaceLayout navigation (M2)', () => {
  it('shows a single "Task & Activity" tab, not separate Tasks/Activities tabs, and no Report tab', () => {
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
    expect(tabs).not.toContain('Task')
    expect(tabs).not.toContain('Aktivitas')
    expect(tabs).not.toContain('Tasks')
    expect(tabs).not.toContain('Activities')
    expect(tabs).not.toContain('Report')
  })
})
