import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DeferredInfo, TASK_STATUS_LABELS, TASK_STATUS_OPTIONS } from './domainUtils'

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
  it('distinguishes Pending from Deferred (Tertunda)', () => {
    expect(TASK_STATUS_LABELS.pending).toBe('Pending')
    expect(TASK_STATUS_LABELS.deferred).toBe('Tertunda')
    expect(TASK_STATUS_LABELS.pending).not.toBe(TASK_STATUS_LABELS.deferred)
  })

  it('exposes pending and deferred as selectable status options', () => {
    const values = TASK_STATUS_OPTIONS.map(o => o.value)
    expect(values).toContain('pending')
    expect(values).toContain('deferred')
  })
})
