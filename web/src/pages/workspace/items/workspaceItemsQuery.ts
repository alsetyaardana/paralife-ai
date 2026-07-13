import type { WorkspaceItemType } from '../../../api/workspace'

export interface WorkspaceItemsQueryState {
  search: string
  itemType: WorkspaceItemType | 'all'
  status: string
  projectId: string
  dateFrom: string
  dateTo: string
  page: number
}

const VALID_ITEM_TYPES = new Set(['all', 'task', 'activity'])
const VALID_STATUSES = new Set(['todo', 'pending', 'doing', 'deferred', 'done', 'archived'])

export const DEFAULT_WORKSPACE_ITEMS_QUERY: WorkspaceItemsQueryState = {
  search: '',
  itemType: 'all',
  status: '',
  projectId: '',
  dateFrom: '',
  dateTo: '',
  page: 1,
}

/** Typed parser with safe defaults — an invalid/garbage query string must
 * never produce a blank screen, only fall back silently. */
export function parseWorkspaceItemsQuery(params: URLSearchParams): WorkspaceItemsQueryState {
  const itemTypeRaw = params.get('item_type') ?? 'all'
  const statusRaw = params.get('status') ?? ''
  const pageRaw = Number(params.get('page') ?? '1')
  return {
    search: params.get('search') ?? '',
    itemType: VALID_ITEM_TYPES.has(itemTypeRaw) ? (itemTypeRaw as WorkspaceItemType | 'all') : 'all',
    status: VALID_STATUSES.has(statusRaw) ? statusRaw : '',
    projectId: /^\d+$/.test(params.get('project_id') ?? '') ? (params.get('project_id') as string) : '',
    dateFrom: params.get('date_from') ?? '',
    dateTo: params.get('date_to') ?? '',
    page: Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1,
  }
}

export function serializeWorkspaceItemsQuery(state: WorkspaceItemsQueryState): URLSearchParams {
  const params = new URLSearchParams()
  if (state.search) params.set('search', state.search)
  if (state.itemType !== 'all') params.set('item_type', state.itemType)
  if (state.status) params.set('status', state.status)
  if (state.projectId) params.set('project_id', state.projectId)
  if (state.dateFrom) params.set('date_from', state.dateFrom)
  if (state.dateTo) params.set('date_to', state.dateTo)
  if (state.page > 1) params.set('page', String(state.page))
  return params
}
