import { apiDelete, apiGet, apiPost, apiPut } from './client'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Area {
  id: number
  module: string
  name: string
  purpose: string
  color: string
  status: string
  sort_order: number
  routines?: Routine[]
  playbooks?: Playbook[]
  created_at: string
  updated_at: string
}

export interface Routine {
  id: number
  area_id: number | null
  module: string
  title: string
  description: string
  cadence: string
  days: string
  time_window: string
  estimate_minutes: number
  checklist: string
  status: string
  last_done_date: string | null
  sort_order: number
  created_at: string
  updated_at: string
}

export interface RoutineLog {
  id: number
  routine_id: number
  done_date: string
  notes: string
  created_at: string
}

export interface Playbook {
  id: number
  area_id: number | null
  module: string
  title: string
  purpose: string
  trigger_context: string
  checklist: string
  expected_output: string
  default_task_pattern: string
  status: string
  version: number
  change_note: string
  sort_order: number
  created_at: string
  updated_at: string
}

// ── API clients ────────────────────────────────────────────────────────────────

export const areasApi = {
  list: (filters: { module?: string; status?: string } = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (filters.module) params.set('module', filters.module)
    if (filters.status) params.set('status', filters.status)
    const qs = params.toString()
    return apiGet<{ areas: Area[] }>(`/api/areas${qs ? '?' + qs : ''}`, signal)
  },
  get: (id: number, signal?: AbortSignal) =>
    apiGet<Area>(`/api/areas/${id}`, signal),
  create: (data: Omit<Area, 'id' | 'routines' | 'playbooks' | 'created_at' | 'updated_at'>) =>
    apiPost<Area>('/api/areas', data),
  update: (id: number, data: Omit<Area, 'id' | 'routines' | 'playbooks' | 'created_at' | 'updated_at'>) =>
    apiPut<Area>(`/api/areas/${id}`, data),
  delete: (id: number) =>
    apiDelete<{ ok: boolean }>(`/api/areas/${id}`),
}

export const routinesApi = {
  list: (filters: { module?: string; status?: string; area_id?: number } = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (filters.module) params.set('module', filters.module)
    if (filters.status) params.set('status', filters.status)
    if (filters.area_id != null) params.set('area_id', String(filters.area_id))
    const qs = params.toString()
    return apiGet<{ routines: Routine[] }>(`/api/routines${qs ? '?' + qs : ''}`, signal)
  },
  get: (id: number, signal?: AbortSignal) =>
    apiGet<Routine>(`/api/routines/${id}`, signal),
  getLogs: (id: number, signal?: AbortSignal) =>
    apiGet<{ logs: RoutineLog[] }>(`/api/routines/${id}/logs`, signal),
  create: (data: Omit<Routine, 'id' | 'last_done_date' | 'created_at' | 'updated_at'>) =>
    apiPost<Routine>('/api/routines', data),
  update: (id: number, data: Omit<Routine, 'id' | 'last_done_date' | 'created_at' | 'updated_at'>) =>
    apiPut<Routine>(`/api/routines/${id}`, data),
  delete: (id: number) =>
    apiDelete<{ ok: boolean }>(`/api/routines/${id}`),
  complete: (id: number, done_date: string, notes = '') =>
    apiPost<Routine>(`/api/routines/${id}/complete`, { done_date, notes }),
  uncomplete: (id: number, date: string) =>
    apiDelete<Routine>(`/api/routines/${id}/complete?date=${date}`),
}

export const playbooksApi = {
  list: (filters: { module?: string; status?: string; area_id?: number } = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (filters.module) params.set('module', filters.module)
    if (filters.status) params.set('status', filters.status)
    if (filters.area_id != null) params.set('area_id', String(filters.area_id))
    const qs = params.toString()
    return apiGet<{ playbooks: Playbook[] }>(`/api/playbooks${qs ? '?' + qs : ''}`, signal)
  },
  get: (id: number, signal?: AbortSignal) =>
    apiGet<Playbook>(`/api/playbooks/${id}`, signal),
  create: (data: Omit<Playbook, 'id' | 'version' | 'created_at' | 'updated_at'>) =>
    apiPost<Playbook>('/api/playbooks', data),
  update: (id: number, data: Omit<Playbook, 'id' | 'version' | 'created_at' | 'updated_at'>) =>
    apiPut<Playbook>(`/api/playbooks/${id}`, data),
  delete: (id: number) =>
    apiDelete<{ ok: boolean }>(`/api/playbooks/${id}`),
}
