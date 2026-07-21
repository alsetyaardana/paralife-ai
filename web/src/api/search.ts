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
  completed_at?: string | null
  /** Note results only: 'notes' (internal Catatan) or 'blog' (Artikel). */
  content_kind?: 'notes' | 'blog'
}

export interface SearchResponse {
  query: string
  page: number
  page_size: number
  total: number
  total_pages: number
  results: SearchResult[]
}

export interface SearchFilters {
  entity_type?: string
  include_completed?: boolean
  include_archived?: boolean
  page?: number
  page_size?: number
}

export const searchApi = {
  search: (
    q: string,
    opts: SearchFilters = {},
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams({ q })
    if (opts.entity_type) params.set('entity_type', opts.entity_type)
    if (opts.include_completed != null) params.set('include_completed', String(opts.include_completed))
    if (opts.include_archived != null) params.set('include_archived', String(opts.include_archived))
    if (opts.page != null) params.set('page', String(opts.page))
    if (opts.page_size != null) params.set('page_size', String(opts.page_size))
    return apiGet<SearchResponse>(`/api/search?${params.toString()}`, signal)
  },
}
