/**
 * Shared date-range utilities for Paralife filters.
 *
 * Canonical rules:
 * - All dates are YYYY-MM-DD strings (ISO local date, no time component).
 * - Week starts on Monday.
 * - "Today" uses the local machine date (consistent with backend business date helper).
 * - Undated items (timebox_date = null/undefined) never match today/week/month scopes;
 *   they only appear in "Semua" (all).
 * - created_at / import timestamps are NOT used as planning dates.
 */

export type DateScope = 'today' | 'week' | 'month' | 'all'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayISO(): string {
  return toISODate(new Date())
}

/** Monday of the current week (ISO week, Mon–Sun). */
export function weekStartISO(): string {
  const d = new Date()
  const day = d.getDay() // 0=Sun
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return toISODate(d)
}

/** Sunday of the current week (ISO week, Mon–Sun). */
export function weekEndISO(): string {
  const d = new Date()
  const day = d.getDay()
  const diff = day === 0 ? 0 : 7 - day
  d.setDate(d.getDate() + diff)
  return toISODate(d)
}

/** Monday of last week (ISO week, Mon–Sun). */
export function lastWeekStartISO(): string {
  const d = new Date()
  const day = d.getDay()
  const diff = (day === 0 ? -6 : 1 - day) - 7
  d.setDate(d.getDate() + diff)
  return toISODate(d)
}

/** Sunday of last week (ISO week, Mon–Sun). */
export function lastWeekEndISO(): string {
  const d = new Date()
  const day = d.getDay()
  const diff = (day === 0 ? 0 : 7 - day) - 7
  d.setDate(d.getDate() + diff)
  return toISODate(d)
}

export function monthStartISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`
}

export function monthEndISO(): string {
  const d = new Date()
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0)
  return toISODate(last)
}

export interface DateRange {
  from: string
  to: string
}

export function dateRangeForScope(scope: Exclude<DateScope, 'all'>): DateRange {
  switch (scope) {
    case 'today': {
      const t = todayISO()
      return { from: t, to: t }
    }
    case 'week':
      return { from: weekStartISO(), to: weekEndISO() }
    case 'month':
      return { from: monthStartISO(), to: monthEndISO() }
  }
}

/** True if a YYYY-MM-DD date string falls within [from, to] inclusive. */
export function inDateRange(date: string | null | undefined, from: string, to: string): boolean {
  if (!date) return false
  return date >= from && date <= to
}

/** Validate custom range: start must be ≤ end. */
export function isValidCustomRange(from: string, to: string): boolean {
  return !!from && !!to && from <= to
}
