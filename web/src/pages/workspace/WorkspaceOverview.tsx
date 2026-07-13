import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Plus, FileText } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import { projectsApi, workspaceItemsApi } from '../../api/workspace'
import { Button } from '../../components/Button/Button'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { Drawer } from '../../components/Drawer/Drawer'
import { useToast } from '../../components/Toast/Toast'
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

export function WorkspaceOverview() {
  const navigate = useNavigate()
  const module = useModule()
  const base = moduleBasePath(module)
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [addProject, setAddProject] = useState(false)
  const [addTask, setAddTask] = useState(false)
  const [addActivity, setAddActivity] = useState(false)

  // Active projects: fetched once (status=active, server-side filtered), reused
  // for both the metric count and the "Proyek Aktif" preview/form dropdown —
  // no fetch-all-projects-then-filter.
  const [projectsForForm] = useApiData(
    (sig) => projectsApi.list({ module, status: 'active' }, sig),
    [rev, module],
  )
  const activeProjectList = projectsForForm.status === 'ok' ? projectsForForm.data.projects : []
  const projectsForTaskForm = activeProjectList

  // Metric counts come from the same unified /api/workspace/items (and, for
  // completed work, /api/workspace/report) endpoints that their destination
  // lists query — page_size=1, reading `total` — so count and destination-list
  // total can never drift apart. No Task/Activity fetch-all happens on this
  // page (the old "Laporan Workspace" full-list preview was removed in M4;
  // see Report at ${base}/report for the reviewable Selesai inbox).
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
  const reportHref = `${base}/report`

  const anyError = projectsForForm.status === 'error'

  function reload() {
    setRev(r => r + 1)
  }

  function onMutate(msg: string) {
    setRev(r => r + 1)
    showToast(msg, 'success')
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
        <Button variant="ghost" size="sm" onClick={() => navigate(reportHref)}>
          <FileText size={14} /> Buka Workspace Report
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
