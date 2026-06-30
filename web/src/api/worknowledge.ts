import { apiDelete, apiGet, apiPut, apiFetch } from './client'

export interface WorkAsset {
  id: number
  title: string
  asset_type: string
  category: string
  tags: string
  description: string
  related_module: string
  related_project_id: number | null
  status: string
  original_name: string
  mime_type: string
  file_size: number
  previewable: boolean
  preview_url: string
  download_url: string
  created_at: string
  updated_at: string
}

export interface WorkAssetFilter {
  asset_type?: string
  status?: string
  related_module?: string
  q?: string
}

export interface WorkAssetUpdateIn {
  title: string
  asset_type: string
  category: string
  tags: string
  description: string
  related_module: string
  related_project_id: number | null
  status: string
}

function buildQuery(params: Record<string, string | undefined>): string {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
  return parts.length ? '?' + parts.join('&') : ''
}

export const worknowledgeApi = {
  list(filter: WorkAssetFilter = {}, signal?: AbortSignal) {
    return apiGet<{ work_assets: WorkAsset[] }>('/api/work-assets' + buildQuery(filter as Record<string, string | undefined>), signal)
  },
  get(id: number, signal?: AbortSignal) {
    return apiGet<WorkAsset>(`/api/work-assets/${id}`, signal)
  },
  create(formData: FormData) {
    return apiFetch<WorkAsset>('/api/work-assets', { method: 'POST', body: formData })
  },
  update(id: number, payload: WorkAssetUpdateIn) {
    return apiPut<WorkAsset>(`/api/work-assets/${id}`, payload)
  },
  delete(id: number) {
    return apiDelete<{ ok: boolean }>(`/api/work-assets/${id}`)
  },
}
