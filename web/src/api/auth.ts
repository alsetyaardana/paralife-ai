import { ApiError, apiFetch, setCsrfToken } from './client'

export interface LoginUser {
  id: number
  username: string
}

export interface LoginResponse {
  csrf_token: string
  user: LoginUser
}

function detailToMessage(detail: unknown, fallback: string): string {
  if (typeof detail === 'string') return detail
  return fallback
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  // Login intentionally returns 401 for bad credentials, so it bypasses
  // apiFetch's generic UnauthorizedError (which discards the response body
  // and always reports "Unauthorized") to surface the real server message.
  const response = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username, password }),
  })

  if (!response.ok) {
    let detail = `HTTP ${response.status}`
    try {
      const json = await response.json()
      detail = detailToMessage(json.detail ?? json, detail)
    } catch {
      // ignore parse error
    }
    throw new ApiError(response.status, detail)
  }

  const data = (await response.json()) as LoginResponse
  setCsrfToken(data.csrf_token)
  return data
}

export function logout(): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/api/logout', { method: 'POST' })
}
