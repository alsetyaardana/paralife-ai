import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import type { ApiDataState } from '../../../hooks/useApiData'
import { commandDayApi, timeboxApi } from '../../../api/command'
import type { TimeboxItem } from '../../../api/command'
import { tasksApi, activitiesApi } from '../../../api/workspace'
import type { Task, Activity } from '../../../api/workspace'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { Badge } from '../../../components/Badge/Badge'
import { Input } from '../../../components/Input/Input'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { Drawer } from '../../../components/Drawer/Drawer'
import { useToast } from '../../../components/Toast/Toast'
import { TaskStatusBadge, fmtDate, today } from '../../domainUtils'
import { useModule, moduleBasePath } from '../ModuleContext'
import styles from '../workspace.module.css'

function shiftDate(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Backlog sections merge two status queries (todo + doing) into one list —
 * this folds their independent loading/error states into a single view so
 * each section shows one skeleton/error, not two. */
type CombinedState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ok' }

function combineStates(a: ApiDataState<unknown>, b: ApiDataState<unknown>): CombinedState {
  if (a.status === 'error') return { status: 'error', message: a.message }
  if (b.status === 'error') return { status: 'error', message: b.message }
  if (a.status === 'loading' || b.status === 'loading') return { status: 'loading' }
  return { status: 'ok' }
}

interface TimeboxFormState {
  timebox_date: string
  timebox_start: string
  timebox_end: string
}

interface TimeboxTarget {
  entity_type: 'task' | 'activity'
  id: number
  title: string
}

export function TimeboxPage() {
  const navigate = useNavigate()
  const module = useModule()
  const base = moduleBasePath(module)
  const { showToast } = useToast()

  const [searchParams, setSearchParams] = useSearchParams()
  const date = searchParams.get('date') || today()
  function setDate(next: string | ((prev: string) => string)) {
    const value = typeof next === 'function' ? next(date) : next
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      params.set('date', value)
      return params
    }, { replace: true })
  }

  const [rev, setRev] = useState(0)
  const [timeboxTarget, setTimeboxTarget] = useState<TimeboxTarget | null>(null)
  const [timeboxForm, setTimeboxForm] = useState<TimeboxFormState>({
    timebox_date: today(),
    timebox_start: '',
    timebox_end: '',
  })
  const [submitting, setSubmitting] = useState(false)

  const [dayState, reloadDay] = useApiData(
    (sig) => commandDayApi.get(date, sig),
    [date, rev],
  )
  // Terjadwal ("scheduled") list is range-aware: an item is shown on `date` if
  // `date` falls anywhere between its timebox_date (Start Date) and its
  // deadline (End Date, inclusive) — not just on an exact timebox_date match
  // like /api/command-day provides. That endpoint stays single-day-only
  // server-side (no `date_to`/range param — see task constraints), so instead
  // we pull a wide window of tasks/activities via the existing date_from/
  // date_to-capable list endpoints and apply the range-overlap match client-
  // side. Window: 60 days back from the selected day (items can only match if
  // their timebox_date <= selected day, so there's no need to look forward);
  // arbitrary but wide enough for realistic planning horizons — see task notes.
  const RANGE_WINDOW_DAYS = 60
  const rangeFrom = shiftDate(date, -RANGE_WINDOW_DAYS)
  const [rangeTasksState, reloadRangeTasks] = useApiData(
    (sig) => tasksApi.list({ module, date_from: rangeFrom, date_to: date }, sig),
    [date, rev, module],
  )
  const [rangeActivitiesState, reloadRangeActivities] = useApiData(
    (sig) => activitiesApi.list({ module, date_from: rangeFrom, date_to: date }, sig),
    [date, rev, module],
  )
  const [backlogState, reloadBacklog] = useApiData(
    (sig) => tasksApi.list({ module, status: 'todo' }, sig),
    [rev, module],
  )
  const [doingState, reloadDoing] = useApiData(
    (sig) => tasksApi.list({ module, status: 'doing' }, sig),
    [rev, module],
  )
  const [backlogActivitiesState, reloadBacklogActivities] = useApiData(
    (sig) => activitiesApi.list({ module, status: 'todo' }, sig),
    [rev, module],
  )
  const [doingActivitiesState, reloadDoingActivities] = useApiData(
    (sig) => activitiesApi.list({ module, status: 'doing' }, sig),
    [rev, module],
  )

  // command-day is not module-scoped server-side (it powers the cross-module
  // Dashboard too), so Timebox filters to the current module client-side —
  // every item already carries a `module` field from the API.
  const dayData = dayState.status === 'ok' ? dayState.data : null
  const overdueItems = (dayData?.overdue ?? []).filter(item => item.module === module)

  // Range-overlap match: item is on `date` if timebox_date <= date <=
  // (deadline || timebox_date). Items with no timebox_date never appear here
  // (they're backlog). Excludes done/archived to replicate command-day's
  // scheduled_items filter.
  function matchesDay(itemDate: string | null | undefined, deadline: string | null | undefined): boolean {
    if (!itemDate) return false
    const end = deadline || itemDate
    return itemDate <= date && date <= end
  }
  const rangeTasks = rangeTasksState.status === 'ok' ? rangeTasksState.data.tasks : []
  const rangeActivities = rangeActivitiesState.status === 'ok' ? rangeActivitiesState.data.activities : []
  const scheduledItems: TimeboxItem[] = [
    ...rangeTasks
      .filter(t => !['done', 'archived'].includes(t.status) && matchesDay(t.timebox_date, t.deadline))
      .map((t): TimeboxItem => ({ ...t, entity_type: 'task' })),
    ...rangeActivities
      .filter(a => !['done', 'archived'].includes(a.status) && matchesDay(a.timebox_date, a.deadline))
      .map((a): TimeboxItem => ({ ...a, entity_type: 'activity' })),
  ].sort((a, b) => {
    const startA = a.timebox_start ?? '99:99'
    const startB = b.timebox_start ?? '99:99'
    if (startA !== startB) return startA < startB ? -1 : 1
    if (a.entity_type !== b.entity_type) return a.entity_type < b.entity_type ? -1 : 1
    return (a.id ?? 0) - (b.id ?? 0)
  })
  const scheduledCombined = combineStates(rangeTasksState, rangeActivitiesState)
  function reloadScheduled() { reloadRangeTasks(); reloadRangeActivities() }
  const backlogTasks = backlogState.status === 'ok' ? backlogState.data.tasks : []
  const doingTasks = doingState.status === 'ok' ? doingState.data.tasks : []
  const backlogActivities = backlogActivitiesState.status === 'ok' ? backlogActivitiesState.data.activities : []
  const doingActivities = doingActivitiesState.status === 'ok' ? doingActivitiesState.data.activities : []

  // Backlog = todo/doing items with no timebox_date (already excludes done/archived,
  // which are never fetched here).
  const taskBacklog = [...backlogTasks, ...doingTasks].filter(t => !t.timebox_date)
  const activityBacklog = [...backlogActivities, ...doingActivities].filter(a => !a.timebox_date)
  const taskBacklogState = combineStates(backlogState, doingState)
  const activityBacklogState = combineStates(backlogActivitiesState, doingActivitiesState)
  function reloadTaskBacklog() { reloadBacklog(); reloadDoing() }
  function reloadActivityBacklog() { reloadBacklogActivities(); reloadDoingActivities() }

  function openTimeboxForm(entity_type: 'task' | 'activity', id: number, title: string) {
    setTimeboxTarget({ entity_type, id, title })
    setTimeboxForm({ timebox_date: date, timebox_start: '', timebox_end: '' })
  }

  async function handleTimeboxSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!timeboxTarget) return
    setSubmitting(true)
    try {
      await timeboxApi.patch(timeboxTarget.entity_type, timeboxTarget.id, {
        timebox_date: timeboxForm.timebox_date || null,
        timebox_start: timeboxForm.timebox_start || null,
        timebox_end: timeboxForm.timebox_end || null,
      })
      setTimeboxTarget(null)
      setRev(r => r + 1)
      showToast('Timebox berhasil diatur', 'success')
    } catch {
      showToast('Gagal mengatur timebox', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const timeboxColumns = [
    {
      key: 'time',
      header: 'Waktu',
      width: '130px',
      render: (row: TimeboxItem) => (
        <span style={{ fontSize: 'var(--font-size-sm)', fontFamily: 'monospace' }}>
          {row.timebox_start ?? '—'}{row.timebox_end ? `–${row.timebox_end}` : ''}
        </span>
      ),
    },
    {
      key: 'title',
      header: 'Judul',
      render: (row: TimeboxItem) => <span style={{ fontWeight: 500 }}>{row.title ?? '—'}</span>,
    },
    {
      key: 'type',
      header: 'Tipe',
      width: '90px',
      render: (row: TimeboxItem) => (
        <Badge color={row.entity_type === 'task' ? 'info' : 'warning'}>
          {row.entity_type === 'task' ? 'Task' : 'Aktivitas'}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
      render: (row: TimeboxItem) => <TaskStatusBadge status={row.status ?? 'todo'} />,
    },
    {
      key: 'project',
      header: 'Proyek',
      width: '140px',
      render: (row: TimeboxItem) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {row.project_name ?? '—'}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '100px',
      render: (row: TimeboxItem) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={e => {
            e.stopPropagation()
            openTimeboxForm(row.entity_type, row.id!, row.title ?? '')
          }}
        >
          Atur
        </Button>
      ),
    },
  ]

  const taskBacklogColumns = [
    {
      key: 'title',
      header: 'Judul',
      render: (row: Task) => <span style={{ fontWeight: 500 }}>{row.title}</span>,
    },
    {
      key: 'project',
      header: 'Proyek',
      width: '150px',
      render: (row: Task) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {row.project_name ?? '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
      render: (row: Task) => <TaskStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: '',
      width: '100px',
      render: (row: Task) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={e => {
            e.stopPropagation()
            openTimeboxForm('task', row.id, row.title)
          }}
        >
          Atur Timebox
        </Button>
      ),
    },
  ]

  const activityBacklogColumns = [
    {
      key: 'title',
      header: 'Judul',
      render: (row: Activity) => <span style={{ fontWeight: 500 }}>{row.title}</span>,
    },
    {
      key: 'category',
      header: 'Kategori',
      width: '150px',
      render: (row: Activity) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {row.category_name ?? '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
      render: (row: Activity) => <TaskStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: '',
      width: '100px',
      render: (row: Activity) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={e => {
            e.stopPropagation()
            openTimeboxForm('activity', row.id, row.title)
          }}
        >
          Atur Timebox
        </Button>
      ),
    },
  ]

  return (
    <div>
      <div className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>Timebox</h2>
      </div>

      <div className={styles.dateBar}>
        <button
          type="button"
          aria-label="Hari sebelumnya"
          className={styles.dateNavButton}
          onClick={() => setDate(d => shiftDate(d, -1))}
        >
          <ChevronLeft size={16} />
        </button>
        <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 500, minWidth: 160, textAlign: 'center' }}>
          {fmtDate(date)}
        </span>
        <button
          type="button"
          aria-label="Hari berikutnya"
          className={styles.dateNavButton}
          onClick={() => setDate(d => shiftDate(d, 1))}
        >
          <ChevronRight size={16} />
        </button>
        <input
          className={styles.dateInput}
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
        />
        <Button variant="secondary" size="sm" onClick={() => setDate(today())}>Hari Ini</Button>
      </div>

      {scheduledCombined.status === 'loading' && (
        <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={5} />)}</div>
      )}

      {scheduledCombined.status === 'error' && (
        <ErrorState message={`Gagal memuat item terjadwal: ${scheduledCombined.message}`} onRetry={reloadScheduled} />
      )}

      {scheduledCombined.status === 'ok' && (
        <div className={styles.sectionBlock}>
          <h3 className={styles.sectionTitle}>
            Terjadwal ({scheduledItems.length})
          </h3>
          <Table
            columns={timeboxColumns}
            rows={scheduledItems}
            rowKey={(r, i) => `${r.entity_type}-${r.id ?? i}`}
            onRowClick={row => {
              if (row.entity_type === 'task') navigate(`${base}/tasks/${row.id}`)
              else navigate(`${base}/activities/${row.id}`)
            }}
            emptyState={
              <EmptyState
                title="Tidak ada item terjadwal"
                description={`Belum ada task atau aktivitas yang dijadwalkan pada ${date}.`}
              />
            }
          />
        </div>
      )}

      {dayState.status === 'loading' && (
        <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={5} />)}</div>
      )}

      {dayState.status === 'error' && (
        <ErrorState message={dayState.message} onRetry={reloadDay} />
      )}

      {dayState.status === 'ok' && overdueItems.length > 0 && (
        <div className={styles.sectionBlock}>
          <h3 className={styles.sectionTitle} style={{ color: 'var(--color-danger)' }}>
            Terlambat ({overdueItems.length})
          </h3>
          <Table
            columns={timeboxColumns}
            rows={overdueItems}
            rowKey={(r, i) => `overdue-${r.entity_type}-${r.id ?? i}`}
            onRowClick={row => {
              if (row.entity_type === 'task') navigate(`${base}/tasks/${row.id}`)
              else navigate(`${base}/activities/${row.id}`)
            }}
          />
        </div>
      )}

      <div className={styles.sectionBlock}>
        <h3 className={styles.sectionTitle}>Task Belum Dijadwalkan ({taskBacklog.length})</h3>
        {taskBacklogState.status === 'loading' && (
          <div>{Array.from({ length: 3 }).map((_, i) => <SkeletonRow key={i} cols={4} />)}</div>
        )}
        {taskBacklogState.status === 'error' && (
          <ErrorState message={taskBacklogState.message} onRetry={reloadTaskBacklog} />
        )}
        {taskBacklogState.status === 'ok' && (
          <Table
            columns={taskBacklogColumns}
            rows={taskBacklog}
            rowKey={r => r.id}
            onRowClick={row => navigate(`${base}/tasks/${row.id}`)}
            emptyState={
              <EmptyState
                title="Tidak ada backlog task"
                description="Semua task sudah memiliki timebox."
              />
            }
          />
        )}
      </div>

      <div className={styles.sectionBlock}>
        <h3 className={styles.sectionTitle}>Activity Belum Dijadwalkan ({activityBacklog.length})</h3>
        {activityBacklogState.status === 'loading' && (
          <div>{Array.from({ length: 3 }).map((_, i) => <SkeletonRow key={i} cols={4} />)}</div>
        )}
        {activityBacklogState.status === 'error' && (
          <ErrorState message={activityBacklogState.message} onRetry={reloadActivityBacklog} />
        )}
        {activityBacklogState.status === 'ok' && (
          <Table
            columns={activityBacklogColumns}
            rows={activityBacklog}
            rowKey={r => r.id}
            onRowClick={row => navigate(`${base}/activities/${row.id}`)}
            emptyState={
              <EmptyState
                title="Tidak ada backlog activity"
                description="Semua aktivitas sudah memiliki timebox."
              />
            }
          />
        )}
      </div>

      <Drawer
        open={!!timeboxTarget}
        title={`Atur Timebox — ${timeboxTarget?.title ?? ''}`}
        onClose={() => setTimeboxTarget(null)}
        width="360px"
      >
        <form className={styles.form} onSubmit={handleTimeboxSubmit}>
          <div className={styles.formField}>
            <label className={styles.formLabel}>Tanggal</label>
            <Input
              type="date"
              value={timeboxForm.timebox_date}
              onChange={e => setTimeboxForm(f => ({ ...f, timebox_date: e.target.value }))}
            />
          </div>
          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label className={styles.formLabel}>Mulai</label>
              <Input
                type="time"
                value={timeboxForm.timebox_start}
                onChange={e => setTimeboxForm(f => ({ ...f, timebox_start: e.target.value }))}
              />
            </div>
            <div className={styles.formField}>
              <label className={styles.formLabel}>Selesai</label>
              <Input
                type="time"
                value={timeboxForm.timebox_end}
                onChange={e => setTimeboxForm(f => ({ ...f, timebox_end: e.target.value }))}
              />
            </div>
          </div>
          <div className={styles.formActions}>
            <Button type="button" variant="secondary" onClick={() => setTimeboxTarget(null)} disabled={submitting}>
              Batal
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Menyimpan…' : 'Simpan'}
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  )
}
