import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NoteForm } from './NoteForm'

describe('NoteForm entry_type options', () => {
  it('only offers entry_type values accepted by the backend CHECK constraint', () => {
    render(<NoteForm categories={[]} onSuccess={vi.fn()} onCancel={vi.fn()} />)
    const typeSelect = screen.getAllByRole('combobox')[0]
    const options = within(typeSelect).getAllByRole('option').map(o => (o as HTMLOptionElement).value)
    expect(options).toEqual(['journal', 'draft_blog', 'public_blog'])
    expect(options).not.toContain('reference')
    expect(options).not.toContain('other')
  })
})
