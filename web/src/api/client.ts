export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export class UnauthorizedError extends ApiError {
  constructor() {
    super(401, 'Unauthorized')
    this.name = 'UnauthorizedError'
  }
}

function detailToMessage(detail: unknown, fallback: string): string {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const messages = detail
      .map(item => {
        if (typeof item === 'string') return item
        if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>
          const msg = obj.msg ?? obj.message ?? obj.detail
          if (typeof msg === 'string') return msg
        }
        return ''
      })
      .filter(Boolean)
    return messages.length ? messages.join('; ') : fallback
  }
  if (detail && typeof detail === 'object') {
    const obj = detail as Record<string, unknown>
    const msg = obj.msg ?? obj.message ?? obj.detail
    if (typeof msg === 'string') return msg
  }
  return fallback
}

let csrfToken: string | null = null

export function setCsrfToken(token: string) {
  csrfToken = token
}

export function getCsrfToken(): string | null {
  return csrfToken
}

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {},
  signal?: AbortSignal,
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  const headers = new Headers(options.headers as HeadersInit | undefined)

  if (MUTATION_METHODS.has(method) && csrfToken) {
    headers.set('X-CSRF-Token', csrfToken)
  }

  if (
    options.body &&
    typeof options.body === 'object' &&
    !(options.body instanceof FormData)
  ) {
    headers.set('Content-Type', 'application/json')
  }

  const body =
    options.body && typeof options.body === 'object' && !(options.body instanceof FormData)
      ? JSON.stringify(options.body)
      : options.body

  const response = await fetch(url, {
    ...options,
    method,
    headers,
    body: body as BodyInit | null | undefined,
    credentials: 'include',
    signal,
  })

  if (response.status === 401) {
    throw new UnauthorizedError()
  }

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

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

export function apiGet<T>(url: string, signal?: AbortSignal): Promise<T> {
  return apiFetch<T>(url, { method: 'GET' }, signal)
}

export function apiPost<T>(url: string, body: unknown): Promise<T> {
  return apiFetch<T>(url, { method: 'POST', body: body as BodyInit })
}

export function apiPut<T>(url: string, body: unknown): Promise<T> {
  return apiFetch<T>(url, { method: 'PUT', body: body as BodyInit })
}

export function apiPatch<T>(url: string, body: unknown): Promise<T> {
  return apiFetch<T>(url, { method: 'PATCH', body: body as BodyInit })
}

export function apiDelete<T>(url: string): Promise<T> {
  return apiFetch<T>(url, { method: 'DELETE' })
}
