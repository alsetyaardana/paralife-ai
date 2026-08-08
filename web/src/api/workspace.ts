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
  outcome: string | null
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
  category_name?: string | null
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

export interface RelationOption {
  id: number
  name: string
}

export interface RelationOptionsResponse<T extends RelationOption = RelationOption> {
  items: T[]
  page: number
  page_size: number
  total: number
  total_pages: number
  has_more: boolean
}

export interface ProjectOptionFilters {
  module: string
  search?: string
  page?: number
  page_size?: number
  include_archived?: boolean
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
  options: (filters: ProjectOptionFilters, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    params.set('module', filters.module)
    if (filters.search) params.set('search', filters.search)
    if (filters.page != null) params.set('page', String(filters.page))
    if (filters.page_size != null) params.set('page_size', String(filters.page_size))
    if (filters.include_archived) params.set('include_archived', 'true')
    return apiGet<RelationOptionsResponse>(`/api/projects/options?${params.toString()}`, signal)
  },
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
  preview: (id: number) =>
    apiGet<{ id: number; title: string; notes_html: string; outcome_html: string }>(`/api/tasks/${id}/preview`),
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
  preview: (id: number) =>
    apiGet<{ id: number; title: string; notes_html: string; outcome_html: string }>(`/api/activities/${id}/preview`),
}

// ── Unified Task & Activity read model (M2) ────────────────────────────────
// Task and Activity remain separate entities/tables/endpoints — this is a
// read-only normalized projection for the combined "Task & Activity" list.

export type WorkspaceItemType = 'task' | 'activity'

export interface WorkspaceItem {
  id: number
  item_type: WorkspaceItemType
  title: string
  status: TaskStatus
  module: string
  project_id: number | null
  project_name: string | null
  scheduled_date: string | null
  completed_at: string | null
  original_scheduled_date: string | null
  deferred_at: string | null
  rescheduled_date: string | null
  notes_preview: string | null
  outcome_preview: string | null
  created_at: string
  updated_at: string
}

/** Identity for React keys / dedup — raw `id` collides across Task and Activity. */
export function workspaceItemKey(item: Pick<WorkspaceItem, 'item_type' | 'id'>): string {
  return `${item.item_type}:${item.id}`
}

export interface WorkspaceItemsResponse {
  items: WorkspaceItem[]
  page: number
  page_size: number
  total: number
  total_pages: number
}

export interface WorkspaceItemFilters {
  module?: string
  item_type?: WorkspaceItemType | 'all'
  status?: string
  /** Only 'open' is supported (todo+pending+doing+deferred). Mutually
   * exclusive with `status` — the backend rejects both being set. */
  status_group?: 'open'
  /** Only valid combined with item_type: 'task'. */
  overdue?: boolean
  project_id?: number
  search?: string
  date_from?: string
  date_to?: string
  sort?: 'scheduled_date' | 'updated_at' | 'title'
  order?: 'asc' | 'desc'
  page?: number
  page_size?: number
}

export const workspaceItemsApi = {
  list: (filters: WorkspaceItemFilters = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (filters.module) params.set('module', filters.module)
    if (filters.item_type) params.set('item_type', filters.item_type)
    if (filters.status) params.set('status', filters.status)
    if (filters.status_group) params.set('status_group', filters.status_group)
    if (filters.overdue) params.set('overdue', 'true')
    if (filters.project_id != null) params.set('project_id', String(filters.project_id))
    if (filters.search) params.set('search', filters.search)
    if (filters.date_from) params.set('date_from', filters.date_from)
    if (filters.date_to) params.set('date_to', filters.date_to)
    if (filters.sort) params.set('sort', filters.sort)
    if (filters.order) params.set('order', filters.order)
    if (filters.page != null) params.set('page', String(filters.page))
    if (filters.page_size != null) params.set('page_size', String(filters.page_size))
    const qs = params.toString()
    return apiGet<WorkspaceItemsResponse>(`/api/workspace/items${qs ? '?' + qs : ''}`, signal)
  },
}

// ── Workspace Report (M4) ────────────────────────────────────────────────────
// Reporting inbox: status='done' AND completed_at set, archived excluded.
// Same read-projection shape as WorkspaceItem; date filters apply to
// completed_at (never scheduled_date/created_at/updated_at).

export interface ReportFilters {
  module?: string
  item_type?: WorkspaceItemType | 'all'
  project_id?: number
  search?: string
  date_from?: string
  date_to?: string
  sort?: 'completed_at' | 'title'
  order?: 'asc' | 'desc'
  page?: number
  page_size?: number
}

export interface ReportArchiveTarget {
  item_type: WorkspaceItemType
  id: number
}

export interface ReportArchiveResult {
  archived: ReportArchiveTarget[]
  failed: (ReportArchiveTarget & { reason: string })[]
  archived_count: number
  failed_count: number
}

export const reportApi = {
  list: (filters: ReportFilters = {}, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    if (filters.module) params.set('module', filters.module)
    if (filters.item_type) params.set('item_type', filters.item_type)
    if (filters.project_id != null) params.set('project_id', String(filters.project_id))
    if (filters.search) params.set('search', filters.search)
    if (filters.date_from) params.set('date_from', filters.date_from)
    if (filters.date_to) params.set('date_to', filters.date_to)
    if (filters.sort) params.set('sort', filters.sort)
    if (filters.order) params.set('order', filters.order)
    if (filters.page != null) params.set('page', String(filters.page))
    if (filters.page_size != null) params.set('page_size', String(filters.page_size))
    const qs = params.toString()
    return apiGet<WorkspaceItemsResponse>(`/api/workspace/report${qs ? '?' + qs : ''}`, signal)
  },
  bulkArchive: (items: ReportArchiveTarget[]) =>
    apiPost<ReportArchiveResult>('/api/workspace/report/archive', { items }),
}

export interface CategoryOptionFilters {
  module: string
  search?: string
  page?: number
  page_size?: number
}

export const categoriesApi = {
  list: (module?: string, signal?: AbortSignal) => {
    const qs = module ? `?module=${module}` : ''
    return apiGet<{ categories: Category[] }>(`/api/categories${qs}`, signal)
  },
  options: (filters: CategoryOptionFilters, signal?: AbortSignal) => {
    const params = new URLSearchParams()
    params.set('module', filters.module)
    if (filters.search) params.set('search', filters.search)
    if (filters.page != null) params.set('page', String(filters.page))
    if (filters.page_size != null) params.set('page_size', String(filters.page_size))
    return apiGet<RelationOptionsResponse>(`/api/categories/options?${params.toString()}`, signal)
  },
  create: (data: Omit<Category, 'id' | 'sort_order'>) =>
    apiPost<Category>('/api/categories', data),
  update: (id: number, data: Omit<Category, 'id' | 'sort_order'>) =>
    apiPut<Category>(`/api/categories/${id}`, data),
  delete: (id: number) =>
    apiDelete<{ ok: boolean }>(`/api/categories/${id}`),
}
