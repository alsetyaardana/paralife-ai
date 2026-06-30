import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { tasksApi, projectsApi } from '../../../api/workspace'
import type { Task, Project } from '../../../api/workspace'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { Drawer } from '../../../components/Drawer/Drawer'
import { useToast } from '../../../components/Toast/Toast'
import {
  TaskStatusBadge, QuadrantBadge, fmtDate, fmtMinutes,
  TASK_STATUS_OPTIONS, QUADRANT_OPTIONS,
} from '../../domainUtils'
import { TaskForm } from './TaskForm'
import { useModule, moduleBasePath } from '../ModuleContext'
import styles from '../workspace.module.css'

export function TaskList() {
  const navigate = useNavigate()
  const module = useModule()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [quadrantFilter, setQuadrantFilter] = useState('')
  const [projectFilter, setProjectFilter] = useState('')
  const [addOpen, setAddOpen] = useState(false)

  const [tasksState, reload] = useApiData(
    (sig) => tasksApi.list({
      module,
      status: statusFilter || undefined,
      quadrant: quadrantFilter || undefined,
      project_id: projectFilter ? Number(projectFilter) : undefined,
    }, sig),
    [rev, statusFilter, quadrantFilter, projectFilter, module],
  )
  const [projectsState] = useApiData(
    (sig) => projectsApi.list({ module, status: 'active' }, sig),
    [rev, module],
  )

  const tasks = tasksState.status === 'ok' ? tasksState.data.tasks : []
  const projects: Project[] = projectsState.status === 'ok' ? projectsState.data.projects : []

  const hasFilters = !!(statusFilter || quadrantFilter || projectFilter)

  function clearFilters() {
    setStatusFilter('')
    setQuadrantFilter('')
    setProjectFilter('')
  }

  function onMutate(msg: string) {
    setRev(r => r + 1)
    showToast(msg, 'success')
  }

  const projectOptions = [
    { value: '', label: 'Semua proyek' },
    ...projects.map(p => ({ value: String(p.id), label: p.name })),
  ]

  const columns = [
    {
      key: 'title',
      header: 'Judul',
      render: (row: Task) => <span style={{ fontWeight: 500 }}>{row.title}</span>,
    },
    {
      key: 'project',
      header: 'Proyek',
      width: '160px',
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
      key: 'quadrant',
      header: 'Kuadran',
      width: '90px',
      render: (row: Task) => row.quadrant ? <QuadrantBadge quadrant={row.quadrant} /> : <span>—</span>,
    },
    {
      key: 'deadline',
      header: 'Deadline',
      width: '120px',
      render: (row: Task) => <span style={{ fontSize: 'var(--font-size-sm)' }}>{fmtDate(row.deadline)}</span>,
    },
    {
      key: 'timebox',
      header: 'Timebox',
      width: '120px',
      render: (row: Task) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {row.timebox_date ?? '—'}
        </span>
      ),
    },
  ]

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Task</h2>
          {tasksState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{tasks.length} task</p>
          )}
        </div>
        <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
          <Plus size={14} /> Tambah Task
        </Button>
      </div>

      <div className={styles.filterBar}>
        <Select
          options={projectOptions}
          value={projectFilter}
          onChange={e => setProjectFilter(e.target.value)}
        />
        <Select
          options={TASK_STATUS_OPTIONS}
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        />
        <Select
          options={QUADRANT_OPTIONS}
          value={quadrantFilter}
          onChange={e => setQuadrantFilter(e.target.value)}
        />
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>Hapus filter</Button>
        )}
      </div>

      {tasksState.status === 'loading' && (
        <div>{Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} cols={6} />)}</div>
      )}

      {tasksState.status === 'error' && (
        <ErrorState message={tasksState.message} onRetry={reload} />
      )}

      {tasksState.status === 'ok' && (
        <Table
          columns={columns}
          rows={tasks}
          rowKey={r => r.id}
          onRowClick={row => navigate(`${moduleBasePath(module)}/tasks/${row.id}`)}
          emptyState={
            hasFilters ? (
              <EmptyState
                title="Tidak ada task yang cocok"
                description="Coba ubah atau hapus filter."
                action={<Button variant="secondary" size="sm" onClick={clearFilters}>Hapus filter</Button>}
              />
            ) : (
              <EmptyState
                title="Belum ada task"
                description="Tambah task workspace pertama Anda."
                action={<Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>+ Tambah Task</Button>}
              />
            )
          }
        />
      )}

      <Drawer open={addOpen} title="Tambah Task" onClose={() => setAddOpen(false)}>
        <TaskForm
          projects={projects}
          onSuccess={() => { setAddOpen(false); onMutate('Task berhasil ditambahkan') }}
          onCancel={() => setAddOpen(false)}
        />
      </Drawer>
    </div>
  )
}
