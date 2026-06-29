import { apiGet } from './client'

export interface BootstrapUser {
  id: number
  username: string
}

export interface BootstrapData {
  csrf_token: string
  user: BootstrapUser
  settings: {
    timezone: string
    max_upload_bytes: number
  }
}

export function fetchBootstrap(signal?: AbortSignal): Promise<BootstrapData> {
  return apiGet<BootstrapData>('/api/bootstrap', signal)
}
