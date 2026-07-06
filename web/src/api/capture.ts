import { apiPost } from './client'

export interface CaptureResult {
  ok: boolean
  items?: unknown[]
  plan?: unknown
  raw?: unknown
}

export interface CaptureIn {
  text: string
  module: string
  revision?: string
  draft?: unknown
}

export interface ApplyIn {
  items: unknown[]
}

export const captureApi = {
  capture(payload: CaptureIn) {
    return apiPost<CaptureResult>('/api/ai/capture', payload)
  },
  apply(payload: ApplyIn) {
    return apiPost<{ ok: boolean; created: { entity_type: string; id: number; title: string }[] }>('/api/ai/apply', payload)
  },
}
