import type { WorkspaceItemType } from '../../../api/workspace'

export interface WorkspaceItemsQueryState {
  search: string
  itemType: WorkspaceItemType | 'all'
  status: string
  statusGroup: '' | 'open'
  overdue: boolean
  projectId: string
  dateFrom: string
  dateTo: string
  page: number
}

const VALID_ITEM_TYPES = new Set(['all', 'task', 'activity'])
const VALID_STATUSES = new Set(['todo', 'pending', 'doing', 'deferred', 'done', 'archived'])
const VALID_STATUS_GROUPS = new Set(['open'])

export const DEFAULT_WORKSPACE_ITEMS_QUERY: WorkspaceItemsQueryState = {
  search: '',
  itemType: 'all',
  status: '',
  statusGroup: '',
  overdue: false,
  projectId: '',
  dateFrom: '',
  dateTo: '',
  page: 1,
}

/** Typed parser with safe defaults — an invalid/garbage query string must
 * never produce a blank screen, only fall back silently. Also normalizes
 * away combinations the backend would reject (status + status_group both
 * set, or overdue on a non-task item_type) so a malformed/hand-edited URL
 * degrades to a sane filtered view instead of surfacing a 422 error state. */
export function parseWorkspaceItemsQuery(params: URLSearchParams): WorkspaceItemsQueryState {
  const itemTypeRaw = params.get('item_type') ?? 'all'
  const itemType: WorkspaceItemType | 'all' = VALID_ITEM_TYPES.has(itemTypeRaw) ? (itemTypeRaw as WorkspaceItemType | 'all') : 'all'

  const statusRaw = params.get('status') ?? ''
  const status = VALID_STATUSES.has(statusRaw) ? statusRaw : ''

  const statusGroupRaw = params.get('status_group') ?? ''
  let statusGroup: '' | 'open' = VALID_STATUS_GROUPS.has(statusGroupRaw) ? (statusGroupRaw as 'open') : ''
  // Ambiguous combination — prefer the exact status, drop the group.
  if (status && statusGroup) statusGroup = ''

  let overdue = params.get('overdue') === 'true'
  // overdue only makes sense for item_type=task — drop it otherwise rather
  // than forwarding a combination the backend would reject.
  if (overdue && itemType !== 'task') overdue = false

  const pageRaw = Number(params.get('page') ?? '1')
  return {
    search: params.get('search') ?? '',
    itemType,
    status,
    statusGroup,
    overdue,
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
  if (!state.status && state.statusGroup) params.set('status_group', state.statusGroup)
  if (state.overdue && state.itemType === 'task') params.set('overdue', 'true')
  if (state.projectId) params.set('project_id', state.projectId)
  if (state.dateFrom) params.set('date_from', state.dateFrom)
  if (state.dateTo) params.set('date_to', state.dateTo)
  if (state.page > 1) params.set('page', String(state.page))
  return params
}
