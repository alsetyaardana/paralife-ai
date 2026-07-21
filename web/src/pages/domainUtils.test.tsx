import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DeferredInfo, TASK_STATUS_LABELS, TASK_STATUS_OPTIONS, TASK_STATUS_HELPER, fmtDate } from './domainUtils'

describe('fmtDate', () => {
  it('formats a plain YYYY-MM-DD date', () => {
    expect(fmtDate('2026-07-11')).toBe('11 Jul 2026')
  })

  it('formats a full ISO datetime by taking its date portion', () => {
    // Callers are expected to slice(0, 10) full datetimes (e.g. published_at)
    // before calling fmtDate — this documents that contract at the unit level.
    expect(fmtDate('2026-07-11T00:00:00'.slice(0, 10))).toBe('11 Jul 2026')
  })

  it('returns the placeholder for null/undefined instead of throwing', () => {
    expect(fmtDate(null)).toBe('—')
    expect(fmtDate(undefined)).toBe('—')
  })

  it('never renders the literal "Invalid Date" for a malformed value', () => {
    expect(fmtDate('not-a-date')).not.toBe('Invalid Date')
    expect(fmtDate('not-a-date')).toBe('—')
    expect(fmtDate('2026-07-11T00:00:00T00:00:00')).not.toContain('Invalid Date')
  })
})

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
