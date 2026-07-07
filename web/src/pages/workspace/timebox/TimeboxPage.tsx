import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { commandDayApi, timeboxApi } from '../../../api/command'
import type { TimeboxItem } from '../../../api/command'
import { tasksApi } from '../../../api/workspace'
import type { Task } from '../../../api/workspace'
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
  const [backlogState] = useApiData(
    (sig) => tasksApi.list({ module, status: 'todo' }, sig),
    [rev, module],
  )
  const [doingState] = useApiData(
    (sig) => tasksApi.list({ module, status: 'doing' }, sig),
    [rev, module],
  )

  // command-day is not module-scoped server-side (it powers the cross-module
  // Dashboard too), so Timebox filters to the current module client-side —
  // every item already carries a `module` field from the API.
  const dayData = dayState.status === 'ok' ? dayState.data : null
  const scheduledItems = (dayData?.timeboxes ?? []).filter(item => item.module === module)
  const overdueItems = (dayData?.overdue ?? []).filter(item => item.module === module)
  const backlogTasks = backlogState.status === 'ok' ? backlogState.data.tasks : []
  const doingTasks = doingState.status === 'ok' ? doingState.data.tasks : []

  // Backlog = tasks with no timebox_date
  const backlog = [...backlogTasks, ...doingTasks].filter(t => !t.timebox_date)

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

  const backlogColumns = [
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

      {dayState.status === 'loading' && (
        <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={5} />)}</div>
      )}

      {dayState.status === 'error' && (
        <ErrorState message={dayState.message} onRetry={reloadDay} />
      )}

      {dayState.status === 'ok' && (
        <>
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

          {overdueItems.length > 0 && (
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
        </>
      )}

      <div className={styles.sectionBlock}>
        <h3 className={styles.sectionTitle}>Backlog (belum ada timebox)</h3>
        {backlogState.status === 'loading' && (
          <div>{Array.from({ length: 3 }).map((_, i) => <SkeletonRow key={i} cols={4} />)}</div>
        )}
        {backlogState.status === 'ok' && (
          <Table
            columns={backlogColumns}
            rows={backlog}
            rowKey={r => r.id}
            onRowClick={row => navigate(`${base}/tasks/${row.id}`)}
            emptyState={
              <EmptyState
                title="Tidak ada backlog"
                description="Semua task sudah memiliki timebox."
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
