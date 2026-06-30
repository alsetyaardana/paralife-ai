import { apiDelete, apiGet, apiPost, apiPut } from './client'

export interface Tool {
  id: number
  title: string
  icon: string
  url: string
  sort_order: number
}

export interface ToolIn {
  title: string
  icon?: string
  url: string
  sort_order?: number
}

export const toolsApi = {
  list(signal?: AbortSignal) {
    return apiGet<{ tools: Tool[] }>('/api/tools', signal)
  },
  create(payload: ToolIn) {
    return apiPost<Tool>('/api/tools', payload)
  },
  update(id: number, payload: ToolIn) {
    return apiPut<Tool>(`/api/tools/${id}`, payload)
  },
  delete(id: number) {
    return apiDelete<{ ok: boolean }>(`/api/tools/${id}`)
  },
}
