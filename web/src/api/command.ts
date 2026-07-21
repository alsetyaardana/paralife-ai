import { apiGet, apiPatch } from './client'
import type { Task, Activity } from './workspace'
import type { Routine, RoutineLog } from './ardspace'

export interface TimeboxItem extends Partial<Omit<Task & Activity, 'outcome'>> {
  entity_type: 'task' | 'activity'
  project_name?: string
  // Task.outcome is `string | null`, Activity.outcome is `string` — omitted
  // from the base above and re-declared here so both shapes are assignable.
  outcome?: string | null
}

export interface CommandDayResponse {
  date: string
  today: string
  timeboxes: TimeboxItem[]
  overdue: TimeboxItem[]
  routines: Routine[]
  routine_logs: RoutineLog[]
}

export const commandDayApi = {
  get: (date?: string, signal?: AbortSignal) => {
    const qs = date ? `?date=${date}` : ''
    return apiGet<CommandDayResponse>(`/api/command-day${qs}`, signal)
  },
}

export const timeboxApi = {
  patch: (entity_type: 'task' | 'activity', id: number, data: {
    timebox_date: string | null
    timebox_start: string | null
    timebox_end: string | null
  }) => apiPatch<{ ok: boolean }>(`/api/timeboxes/${entity_type}/${id}`, data),
}
