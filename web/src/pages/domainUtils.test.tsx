import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DeferredInfo, TASK_STATUS_LABELS, TASK_STATUS_OPTIONS, TASK_STATUS_HELPER } from './domainUtils'

describe('DeferredInfo', () => {
  it('renders nothing when there is no original scheduled date', () => {
    const { container } = render(<DeferredInfo originalScheduledDate={null} rescheduledDate={null} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows "belum dijadwalkan ulang" when there is no reschedule date', () => {
    render(<DeferredInfo originalScheduledDate="2026-07-10" rescheduledDate={null} />)
    expect(screen.getByText(/Tertunda sejak/)).toBeInTheDocument()
    expect(screen.getByText(/belum dijadwalkan ulang/)).toBeInTheDocument()
  })

  it('shows original -> rescheduled date range when rescheduled', () => {
    render(<DeferredInfo originalScheduledDate="2026-07-10" rescheduledDate="2026-07-15" />)
    expect(screen.getByText(/Tertunda dari/)).toBeInTheDocument()
    expect(screen.getByText(/ke/)).toBeInTheDocument()
  })
})

describe('status taxonomy', () => {
  it('gives Todo and Pending distinct, non-overlapping labels', () => {
    expect(TASK_STATUS_LABELS.todo).toBe('Siap Dikerjakan')
    expect(TASK_STATUS_LABELS.pending).toBe('Menunggu')
    expect(TASK_STATUS_LABELS.todo).not.toBe(TASK_STATUS_LABELS.pending)
  })

  it('distinguishes Pending from Deferred (Tertunda)', () => {
    expect(TASK_STATUS_LABELS.pending).toBe('Menunggu')
    expect(TASK_STATUS_LABELS.deferred).toBe('Tertunda')
    expect(TASK_STATUS_LABELS.pending).not.toBe(TASK_STATUS_LABELS.deferred)
  })

  it('exposes pending and deferred as selectable status options', () => {
    const values = TASK_STATUS_OPTIONS.map(o => o.value)
    expect(values).toContain('pending')
    expect(values).toContain('deferred')
  })

  it('gives every status a distinct helper description', () => {
    const statuses = ['todo', 'pending', 'doing', 'deferred', 'done', 'archived']
    const texts = statuses.map(s => TASK_STATUS_HELPER[s])
    expect(texts.every(Boolean)).toBe(true)
    expect(new Set(texts).size).toBe(statuses.length)
  })
})
