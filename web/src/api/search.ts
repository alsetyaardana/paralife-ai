import { apiGet } from './client'

export interface SearchResult {
  entity_type: string
  id: number
  title: string
  subtitle: string
  module: string
  status: string
  route: string | null
  project_id?: number
  content?: string
}

export interface SearchResponse {
  query: string
  total: number
  results: SearchResult[]
}

export const searchApi = {
  search: (
    q: string,
    opts: { include_archived?: boolean; entity_type?: string; limit?: number } = {},
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams({ q })
    if (opts.include_archived) params.set('include_archived', 'true')
    if (opts.entity_type) params.set('entity_type', opts.entity_type)
    if (opts.limit) params.set('limit', String(opts.limit))
    return apiGet<SearchResponse>(`/api/search?${params.toString()}`, signal)
  },
}
