export interface SearchQueryState {
  q: string
  itemType: string
  includeCompleted: boolean
  includeArchived: boolean
  page: number
}

const VALID_ITEM_TYPES = new Set(['', 'project', 'task', 'activity', 'area', 'routine', 'playbook', 'note'])

export const DEFAULT_SEARCH_QUERY: SearchQueryState = {
  q: '',
  itemType: '',
  includeCompleted: true,
  includeArchived: true,
  page: 1,
}

function parseBoolDefaultTrue(value: string | null): boolean {
  // Absent or garbage → the safe historical-search default (true), not false.
  if (value === 'false') return false
  return true
}

/** Typed parser with safe defaults — an invalid/garbage query string must
 * never produce a blank screen, only fall back silently to the default
 * historical-search scope (include_completed=true, include_archived=true). */
export function parseSearchQuery(params: URLSearchParams): SearchQueryState {
  const itemTypeRaw = params.get('item_type') ?? ''
  const itemType = VALID_ITEM_TYPES.has(itemTypeRaw) ? itemTypeRaw : ''

  const pageRaw = Number(params.get('page') ?? '1')

  return {
    q: params.get('q') ?? '',
    itemType,
    includeCompleted: parseBoolDefaultTrue(params.get('include_completed')),
    includeArchived: parseBoolDefaultTrue(params.get('include_archived')),
    page: Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1,
  }
}

export function serializeSearchQuery(state: SearchQueryState): URLSearchParams {
  const params = new URLSearchParams()
  if (state.q) params.set('q', state.q)
  if (state.itemType) params.set('item_type', state.itemType)
  // Only write the flag when it deviates from the default so a plain
  // /search?q=... URL still means "search everything" (default-safe URL).
  if (!state.includeCompleted) params.set('include_completed', 'false')
  if (!state.includeArchived) params.set('include_archived', 'false')
  if (state.page > 1) params.set('page', String(state.page))
  return params
}
