import { apiDelete, apiGet, apiPost, apiPut } from './client'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Category {
  id: number
  module: string
  name: string
  color: string
  sort_order: number
}

export interface Task {
  id: number
  project_id: number
  project_name?: string
  module?: string
  activity_type: string
  title: string
  notes: string
  quadrant: string
  status: string
  progress: number
  deadline: string | null
  timebox_date: string | null
  timebox_start: string | null
  timebox_end: string | null
  estimate_minutes: number
  actual_minutes: number
  original_scheduled_date: string | null
  deferred_at: string | null
  rescheduled_date: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface Project {
  id: number
  module: string
  category_id: number | null
  name: string
  description: string
  deadline: string | null
  status: string
  sort_order: number
  tasks: Task[]
  created_at: string
  updated_at: string
}

export interface Activity {
  id: number
  module: string
  category_id: number | null
  activity_type: string
  title: string
  notes: string
  outcome: string
  quadrant: string
  status: string
  deadline: string | null
  timebox_date: string | null
  timebox_start: string | null
  timebox_end: string | null
  estimate_minutes: number
  actual_minutes: number
  original_scheduled_date: string | null
  deferred_at: string | null
  rescheduled_date: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export type ProjectStatus = 'active' | 'done' | 'archived'
export type TaskStatus = 'todo' | 'doing' | 'pending' | 'deferred' | 'done' | 'archived'
export type ActivityStatus = 'todo' | 'doing' | 'pending' | 'deferred' | 'done' | 'archived'
export type Quadrant = 'Q1' | 'Q2' | 'Q3' | 'Q4'

// ── API clients ────────────────────────────────────────────────────────────────

export interface ProjectFilters {
  module?: string
  status?: string
  category_id?: number
}

export const projectsApi = {
  list: (filters: ProjectFilters = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (filters.module) params.set('module', filters.module)
    if (filters.status) params.set('status', filters.status)
    if (filters.category_id != null) params.set('category_id', String(filters.category_id))
    const qs = params.toString()
    return apiGet<{ projects: Project[] }>(`/api/projects${qs ? '?' + qs : ''}`, signal)
  },
  get: (id: number, signal?: AbortSignal) =>
    apiGet<Project>(`/api/projects/${id}`, signal),
  create: (data: Omit<Project, 'id' | 'tasks' | 'created_at' | 'updated_at'>) =>
    apiPost<Project>('/api/projects', data),
  update: (id: number, data: Omit<Project, 'id' | 'tasks' | 'created_at' | 'updated_at'>) =>
    apiPut<Project>(`/api/projects/${id}`, data),
  delete: (id: number) =>
    apiDelete<{ ok: boolean }>(`/api/projects/${id}`),
}

export interface TaskFilters {
  module?: string
  project_id?: number
  status?: string
  quadrant?: string
  timebox_date?: string
  date_from?: string
  date_to?: string
}

export const tasksApi = {
  list: (filters: TaskFilters = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (filters.module) params.set('module', filters.module)
    if (filters.project_id != null) params.set('project_id', String(filters.project_id))
    if (filters.status) params.set('status', filters.status)
    if (filters.quadrant) params.set('quadrant', filters.quadrant)
    if (filters.timebox_date) params.set('timebox_date', filters.timebox_date)
    if (filters.date_from) params.set('date_from', filters.date_from)
    if (filters.date_to) params.set('date_to', filters.date_to)
    const qs = params.toString()
    return apiGet<{ tasks: Task[] }>(`/api/tasks${qs ? '?' + qs : ''}`, signal)
  },
  get: (id: number, signal?: AbortSignal) =>
    apiGet<Task>(`/api/tasks/${id}`, signal),
  create: (data: Omit<Task, 'id' | 'project_name' | 'original_scheduled_date' | 'deferred_at' | 'rescheduled_date' | 'completed_at' | 'created_at' | 'updated_at'>) =>
    apiPost<Task>('/api/tasks', data),
  update: (id: number, data: Omit<Task, 'id' | 'project_name' | 'original_scheduled_date' | 'deferred_at' | 'rescheduled_date' | 'completed_at' | 'created_at' | 'updated_at'>) =>
    apiPut<Task>(`/api/tasks/${id}`, data),
  delete: (id: number) =>
    apiDelete<{ ok: boolean }>(`/api/tasks/${id}`),
  patchTimebox: (id: number, data: { timebox_date: string | null; timebox_start: string | null; timebox_end: string | null }) =>
    apiPut<{ ok: boolean }>(`/api/timeboxes/task/${id}`, data),
}

export interface ActivityFilters {
  module?: string
  status?: string
  category_id?: number
  quadrant?: string
  timebox_date?: string
  date_from?: string
  date_to?: string
}

export const activitiesApi = {
  list: (filters: ActivityFilters = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (filters.module) params.set('module', filters.module)
    if (filters.status) params.set('status', filters.status)
    if (filters.category_id != null) params.set('category_id', String(filters.category_id))
    if (filters.quadrant) params.set('quadrant', filters.quadrant)
    if (filters.timebox_date) params.set('timebox_date', filters.timebox_date)
    if (filters.date_from) params.set('date_from', filters.date_from)
    if (filters.date_to) params.set('date_to', filters.date_to)
    const qs = params.toString()
    return apiGet<{ activities: Activity[] }>(`/api/activities${qs ? '?' + qs : ''}`, signal)
  },
  get: (id: number, signal?: AbortSignal) =>
    apiGet<Activity>(`/api/activities/${id}`, signal),
  create: (data: Omit<Activity, 'id' | 'original_scheduled_date' | 'deferred_at' | 'rescheduled_date' | 'completed_at' | 'created_at' | 'updated_at'>) =>
    apiPost<Activity>('/api/activities', data),
  update: (id: number, data: Omit<Activity, 'id' | 'original_scheduled_date' | 'deferred_at' | 'rescheduled_date' | 'completed_at' | 'created_at' | 'updated_at'>) =>
    apiPut<Activity>(`/api/activities/${id}`, data),
  delete: (id: number) =>
    apiDelete<{ ok: boolean }>(`/api/activities/${id}`),
}

export const categoriesApi = {
  list: (module?: string, signal?: AbortSignal) => {
    const qs = module ? `?module=${module}` : ''
    return apiGet<{ categories: Category[] }>(`/api/categories${qs}`, signal)
  },
  create: (data: Omit<Category, 'id' | 'sort_order'>) =>
    apiPost<Category>('/api/categories', data),
  update: (id: number, data: Omit<Category, 'id' | 'sort_order'>) =>
    apiPut<Category>(`/api/categories/${id}`, data),
  delete: (id: number) =>
    apiDelete<{ ok: boolean }>(`/api/categories/${id}`),
}
