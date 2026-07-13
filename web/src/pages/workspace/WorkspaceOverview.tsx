import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Plus, Archive, CheckCircle2, Clock } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import { projectsApi, tasksApi, activitiesApi, workspaceItemsApi } from '../../api/workspace'
import type { Task, Activity } from '../../api/workspace'
import { Button } from '../../components/Button/Button'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { Drawer } from '../../components/Drawer/Drawer'
import { useToast } from '../../components/Toast/Toast'
import { fmtMinutes, DeferredInfo } from '../domainUtils'
import { weekStartISO, weekEndISO } from '../dateUtils'
import { ProjectForm } from './projects/ProjectForm'
import { TaskForm } from './tasks/TaskForm'
import { ActivityForm } from './activities/ActivityForm'
import { useModule, moduleBasePath, moduleLabel } from './ModuleContext'
import styles from './workspace.module.css'

type MetricState = { status: 'loading' } | { status: 'ok'; count: number } | { status: 'error' }

function MetricCard({ label, href, ariaLabel, state, danger }: {
  label: string
  href: string
  ariaLabel: string
  state: MetricState
  danger?: boolean
}) {
  const display = state.status === 'loading' ? '—' : state.status === 'error' ? '!' : String(state.count)
  return (
    <Link
      to={href}
      className={[styles.statCard, styles.statCardLink].join(' ')}
      aria-label={state.status === 'ok' ? ariaLabel : label}
      title={state.status === 'error' ? 'Gagal memuat — klik untuk buka daftar' : undefined}
    >
      <p className={styles.statLabel}>{label}</p>
      <p className={[styles.statValue, danger && state.status === 'ok' && state.count > 0 ? styles.statValueDanger : ''].join(' ')}>
        {display}
      </p>
    </Link>
  )
}

function taskUpdatePayload(t: Task, overrides: Partial<Task> = {}) {
  return {
    project_id: t.project_id,
    module: t.module,
    activity_type: t.activity_type,
    title: t.title,
    notes: t.notes,
    quadrant: t.quadrant,
    status: t.status,
    progress: t.progress,
    deadline: t.deadline,
    timebox_date: t.timebox_date,
    timebox_start: t.timebox_start,
    timebox_end: t.timebox_end,
    estimate_minutes: t.estimate_minutes,
    actual_minutes: t.actual_minutes,
    ...overrides,
  }
}

function activityUpdatePayload(a: Activity, overrides: Partial<Activity> = {}) {
  return {
    module: a.module,
    category_id: a.category_id,
    activity_type: a.activity_type,
    title: a.title,
    notes: a.notes,
    outcome: a.outcome,
    quadrant: a.quadrant,
    status: a.status,
    deadline: a.deadline,
    timebox_date: a.timebox_date,
    timebox_start: a.timebox_start,
    timebox_end: a.timebox_end,
    estimate_minutes: a.estimate_minutes,
    actual_minutes: a.actual_minutes,
    ...overrides,
  }
}

export function WorkspaceOverview() {
  const navigate = useNavigate()
  const module = useModule()
  const base = moduleBasePath(module)
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [addProject, setAddProject] = useState(false)
  const [addTask, setAddTask] = useState(false)
  const [addActivity, setAddActivity] = useState(false)
  const [archivingKey, setArchivingKey] = useState<string | null>(null)

  // Laporan Workspace (Selesai/Tertunda) still needs the full Task/Activity
  // lists for this module — that section is out of scope for this milestone
  // (Workspace Report is a separate, later milestone; see PATCH_NOTES).
  const [tasksState] = useApiData(
    (sig) => tasksApi.list({ module }, sig),
    [rev, module],
  )
  const [activitiesState] = useApiData(
    (sig) => activitiesApi.list({ module }, sig),
    [rev, module],
  )
  // Active projects: fetched once (status=active, server-side filtered), reused
  // for both the metric count and the "Proyek Aktif" preview/form dropdown —
  // no separate fetch-all-projects-then-filter.
  const [projectsForForm] = useApiData(
    (sig) => projectsApi.list({ module, status: 'active' }, sig),
    [rev, module],
  )

  const tasks = tasksState.status === 'ok' ? tasksState.data.tasks : []
  const activities = activitiesState.status === 'ok' ? activitiesState.data.activities : []
  const activeProjectList = projectsForForm.status === 'ok' ? projectsForForm.data.projects : []
  const projectsForTaskForm = activeProjectList

  // Metric counts below come from the same unified /api/workspace/items
  // endpoint (page_size=1, reading `total`) that the destination list itself
  // queries — count and destination-list total can never drift apart because
  // they're the same server-side predicate, not a duplicated frontend filter.
  const weekStart = weekStartISO()
  const weekEnd = weekEndISO()

  const [openTasksState] = useApiData(
    (sig) => workspaceItemsApi.list({ module, item_type: 'task', status_group: 'open', page_size: 1 }, sig),
    [rev, module],
  )
  const [overdueTasksState] = useApiData(
    (sig) => workspaceItemsApi.list({ module, item_type: 'task', overdue: true, page_size: 1 }, sig),
    [rev, module],
  )
  const [weekActivitiesState] = useApiData(
    (sig) => workspaceItemsApi.list({ module, item_type: 'activity', date_from: weekStart, date_to: weekEnd, page_size: 1 }, sig),
    [rev, module, weekStart, weekEnd],
  )

  const toMetric = (s: typeof openTasksState): MetricState =>
    s.status === 'ok' ? { status: 'ok', count: s.data.total } : s.status === 'error' ? { status: 'error' } : { status: 'loading' }

  const activeProjectsMetric: MetricState = projectsForForm.status === 'ok'
    ? { status: 'ok', count: activeProjectList.length }
    : projectsForForm.status === 'error' ? { status: 'error' } : { status: 'loading' }
  const openTasksMetric = toMetric(openTasksState)
  const overdueTasksMetric = toMetric(overdueTasksState)
  const weekActivitiesMetric = toMetric(weekActivitiesState)

  const itemsBase = `${base}/items`
  const activeProjectsHref = `${base}/projects?status=active`
  const openTasksHref = `${itemsBase}?item_type=task&status_group=open`
  const overdueTasksHref = `${itemsBase}?item_type=task&overdue=true`
  const weekActivitiesHref = `${itemsBase}?item_type=activity&date_from=${weekStart}&date_to=${weekEnd}`

  const anyLoading = tasksState.status === 'loading' || activitiesState.status === 'loading'
  const anyError = tasksState.status === 'error' || activitiesState.status === 'error'

  function reload() {
    setRev(r => r + 1)
  }

  function onMutate(msg: string) {
    setRev(r => r + 1)
    showToast(msg, 'success')
  }

  const completedTasks = tasks.filter(t => t.status === 'done')
  const completedActivities = activities.filter(a => a.status === 'done')
  const deferredTasks = tasks.filter(t => t.status === 'deferred')
  const deferredActivities = activities.filter(a => a.status === 'deferred')

  async function archiveTask(t: Task) {
    const key = `task-${t.id}`
    setArchivingKey(key)
    try {
      await tasksApi.update(t.id, taskUpdatePayload(t, { status: 'archived' }))
      onMutate('Task berhasil diarsipkan')
    } catch {
      showToast('Gagal mengarsipkan task', 'error')
    } finally {
      setArchivingKey(null)
    }
  }

  async function archiveActivity(a: Activity) {
    const key = `activity-${a.id}`
    setArchivingKey(key)
    try {
      await activitiesApi.update(a.id, activityUpdatePayload(a, { status: 'archived' }))
      onMutate('Aktivitas berhasil diarsipkan')
    } catch {
      showToast('Gagal mengarsipkan aktivitas', 'error')
    } finally {
      setArchivingKey(null)
    }
  }

  if (anyError) {
    return <ErrorState message="Gagal memuat data workspace" onRetry={reload} />
  }

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Overview</h2>
          <p className={styles.pageSubtitle}>Ringkasan {moduleLabel(module)}</p>
        </div>
      </div>

      <div className={styles.statsGrid}>
        <MetricCard
          label="Proyek Aktif"
          href={activeProjectsHref}
          state={activeProjectsMetric}
          ariaLabel={activeProjectsMetric.status === 'ok' ? `Lihat ${activeProjectsMetric.count} proyek aktif` : 'Lihat proyek aktif'}
        />
        <MetricCard
          label="Task Terbuka"
          href={openTasksHref}
          state={openTasksMetric}
          ariaLabel={openTasksMetric.status === 'ok' ? `Lihat ${openTasksMetric.count} task terbuka` : 'Lihat task terbuka'}
        />
        <MetricCard
          label="Task Terlambat"
          href={overdueTasksHref}
          state={overdueTasksMetric}
          danger
          ariaLabel={overdueTasksMetric.status === 'ok' ? `Lihat ${overdueTasksMetric.count} task terlambat` : 'Lihat task terlambat'}
        />
        <MetricCard
          label="Aktivitas Minggu Ini"
          href={weekActivitiesHref}
          state={weekActivitiesMetric}
          ariaLabel={weekActivitiesMetric.status === 'ok' ? `Lihat ${weekActivitiesMetric.count} aktivitas minggu ini` : 'Lihat aktivitas minggu ini'}
        />
      </div>

      <div className={styles.quickActions}>
        <Button variant="primary" size="sm" onClick={() => setAddProject(true)}>
          <Plus size={14} /> Tambah Proyek
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setAddTask(true)}>
          <Plus size={14} /> Tambah Task
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setAddActivity(true)}>
          <Plus size={14} /> Tambah Aktivitas
        </Button>
      </div>

      {projectsForForm.status === 'ok' && activeProjectList.length > 0 && (
        <div className={styles.sectionBlock}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>Proyek Aktif</h3>
            <Button variant="ghost" size="sm" onClick={() => navigate(activeProjectsHref)}>
              Lihat Semua Proyek Aktif
            </Button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {activeProjectList.slice(0, 5).map(p => (
              <div
                key={p.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '10px 14px',
                  background: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                }}
                onClick={() => navigate(`${base}/projects/${p.id}`)}
              >
                <span style={{ flex: 1, fontWeight: 500 }}>{p.name}</span>
                <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                  {p.tasks.filter(t => t.status !== 'done' && t.status !== 'archived').length} task
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!anyLoading && (
        <div className={styles.sectionBlock}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>Laporan Workspace</h3>
          </div>

          <div style={{ marginBottom: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <CheckCircle2 size={14} style={{ color: 'var(--color-success)' }} />
              <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600 }}>
                Selesai ({completedTasks.length + completedActivities.length})
              </span>
            </div>
            {completedTasks.length === 0 && completedActivities.length === 0 ? (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', margin: 0 }}>
                Belum ada task atau aktivitas yang selesai.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {completedTasks.map(t => (
                  <div
                    key={`task-${t.id}`}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '10px 14px',
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    <span style={{ flex: 1, fontWeight: 500 }}>{t.title}</span>
                    <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                      {t.project_name || 'Task'}{t.actual_minutes > 0 ? ` · ${fmtMinutes(t.actual_minutes)}` : ''}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={archivingKey === `task-${t.id}`}
                      onClick={() => archiveTask(t)}
                    >
                      <Archive size={13} /> Arsipkan
                    </Button>
                  </div>
                ))}
                {completedActivities.map(a => (
                  <div
                    key={`activity-${a.id}`}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '10px 14px',
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    <span style={{ flex: 1, fontWeight: 500 }}>{a.title}</span>
                    <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                      Aktivitas{a.actual_minutes > 0 ? ` · ${fmtMinutes(a.actual_minutes)}` : ''}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={archivingKey === `activity-${a.id}`}
                      onClick={() => archiveActivity(a)}
                    >
                      <Archive size={13} /> Arsipkan
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Clock size={14} style={{ color: 'var(--color-text-muted)' }} />
              <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600 }}>
                Tertunda ({deferredTasks.length + deferredActivities.length})
              </span>
            </div>
            {deferredTasks.length === 0 && deferredActivities.length === 0 ? (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', margin: 0 }}>
                Tidak ada task atau aktivitas yang tertunda.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {deferredTasks.map(t => (
                  <div
                    key={`task-${t.id}`}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '10px 14px',
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                    }}
                    onClick={() => navigate(`${base}/tasks/${t.id}`)}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 500 }}>{t.title}</div>
                      <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                        <DeferredInfo originalScheduledDate={t.original_scheduled_date} rescheduledDate={t.rescheduled_date} />
                      </div>
                    </div>
                    <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                      {t.project_name || 'Task'}
                    </span>
                  </div>
                ))}
                {deferredActivities.map(a => (
                  <div
                    key={`activity-${a.id}`}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '10px 14px',
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                    }}
                    onClick={() => navigate(`${base}/activities/${a.id}`)}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 500 }}>{a.title}</div>
                      <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                        <DeferredInfo originalScheduledDate={a.original_scheduled_date} rescheduledDate={a.rescheduled_date} />
                      </div>
                    </div>
                    <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                      Aktivitas
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <Drawer open={addProject} title="Tambah Proyek" onClose={() => setAddProject(false)}>
        <ProjectForm
          onSuccess={() => { setAddProject(false); onMutate('Proyek berhasil ditambahkan') }}
          onCancel={() => setAddProject(false)}
        />
      </Drawer>

      <Drawer open={addTask} title="Tambah Task" onClose={() => setAddTask(false)}>
        <TaskForm
          projects={projectsForTaskForm}
          onSuccess={() => { setAddTask(false); onMutate('Task berhasil ditambahkan') }}
          onCancel={() => setAddTask(false)}
        />
      </Drawer>

      <Drawer open={addActivity} title="Tambah Aktivitas" onClose={() => setAddActivity(false)}>
        <ActivityForm
          onSuccess={() => { setAddActivity(false); onMutate('Aktivitas berhasil ditambahkan') }}
          onCancel={() => setAddActivity(false)}
        />
      </Drawer>
    </div>
  )
}
