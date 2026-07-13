import type { WorkspaceItemType } from '../../../api/workspace'
import { weekStartISO, weekEndISO, lastWeekStartISO, lastWeekEndISO, monthStartISO, monthEndISO, isValidCustomRange } from '../../dateUtils'

export type ReportPeriod = 'this_week' | 'last_week' | 'this_month' | 'custom'

export interface ReportQueryState {
  period: ReportPeriod
  customFrom: string
  customTo: string
  itemType: WorkspaceItemType | 'all'
  projectId: string
  search: string
  page: number
}

const VALID_PERIODS = new Set(['this_week', 'last_week', 'this_month', 'custom'])
const VALID_ITEM_TYPES = new Set(['all', 'task', 'activity'])

export const DEFAULT_REPORT_QUERY: ReportQueryState = {
  period: 'this_week',
  customFrom: '',
  customTo: '',
  itemType: 'all',
  projectId: '',
  search: '',
  page: 1,
}

/** Resolves a period into a concrete [date_from, date_to] range using the
 * app's Monday–Sunday week convention (same helper the M3 Overview metric
 * uses). For 'custom' with an incomplete/invalid range, falls back to
 * this_week rather than sending a broken filter to the backend. */
export function resolveReportRange(state: ReportQueryState): { from: string; to: string } {
  switch (state.period) {
    case 'last_week':
      return { from: lastWeekStartISO(), to: lastWeekEndISO() }
    case 'this_month':
      return { from: monthStartISO(), to: monthEndISO() }
    case 'custom':
      if (isValidCustomRange(state.customFrom, state.customTo)) {
        return { from: state.customFrom, to: state.customTo }
      }
      return { from: weekStartISO(), to: weekEndISO() }
    case 'this_week':
    default:
      return { from: weekStartISO(), to: weekEndISO() }
  }
}

export function parseReportQuery(params: URLSearchParams): ReportQueryState {
  const periodRaw = params.get('period') ?? 'this_week'
  const period: ReportPeriod = VALID_PERIODS.has(periodRaw) ? (periodRaw as ReportPeriod) : 'this_week'
  const itemTypeRaw = params.get('item_type') ?? 'all'
  const pageRaw = Number(params.get('page') ?? '1')
  return {
    period,
    customFrom: params.get('date_from') ?? '',
    customTo: params.get('date_to') ?? '',
    itemType: VALID_ITEM_TYPES.has(itemTypeRaw) ? (itemTypeRaw as WorkspaceItemType | 'all') : 'all',
    projectId: /^\d+$/.test(params.get('project_id') ?? '') ? (params.get('project_id') as string) : '',
    search: params.get('search') ?? '',
    page: Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1,
  }
}

export function serializeReportQuery(state: ReportQueryState): URLSearchParams {
  const params = new URLSearchParams()
  if (state.period !== 'this_week') params.set('period', state.period)
  if (state.period === 'custom') {
    if (state.customFrom) params.set('date_from', state.customFrom)
    if (state.customTo) params.set('date_to', state.customTo)
  }
  if (state.itemType !== 'all') params.set('item_type', state.itemType)
  if (state.projectId) params.set('project_id', state.projectId)
  if (state.search) params.set('search', state.search)
  if (state.page > 1) params.set('page', String(state.page))
  return params
}
