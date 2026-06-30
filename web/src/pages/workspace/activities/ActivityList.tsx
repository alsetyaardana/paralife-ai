import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { activitiesApi } from '../../../api/workspace'
import type { Activity } from '../../../api/workspace'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { Drawer } from '../../../components/Drawer/Drawer'
import { useToast } from '../../../components/Toast/Toast'
import {
  TaskStatusBadge, QuadrantBadge, fmtMinutes,
  TASK_STATUS_OPTIONS, QUADRANT_OPTIONS, ACTIVITY_TYPE_LABELS,
} from '../../domainUtils'
import { ActivityForm } from './ActivityForm'
import { useModule, moduleBasePath } from '../ModuleContext'
import styles from '../workspace.module.css'

const ACTIVITY_TYPE_OPTIONS = [
  { value: '', label: 'Semua tipe' },
  ...Object.entries(ACTIVITY_TYPE_LABELS).map(([value, label]) => ({ value, label })),
]

export function ActivityList() {
  const navigate = useNavigate()
  const module = useModule()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [quadrantFilter, setQuadrantFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [addOpen, setAddOpen] = useState(false)

  const [activitiesState, reload] = useApiData(
    (sig) => activitiesApi.list({
      module,
      status: statusFilter || undefined,
      quadrant: quadrantFilter || undefined,
    }, sig),
    [rev, statusFilter, quadrantFilter, module],
  )

  const allActivities = activitiesState.status === 'ok' ? activitiesState.data.activities : []
  const activities = typeFilter
    ? allActivities.filter(a => a.activity_type === typeFilter)
    : allActivities

  const hasFilters = !!(statusFilter || quadrantFilter || typeFilter)

  function clearFilters() {
    setStatusFilter('')
    setQuadrantFilter('')
    setTypeFilter('')
  }

  function onMutate(msg: string) {
    setRev(r => r + 1)
    showToast(msg, 'success')
  }

  const columns = [
    {
      key: 'title',
      header: 'Judul',
      render: (row: Activity) => <span style={{ fontWeight: 500 }}>{row.title}</span>,
    },
    {
      key: 'type',
      header: 'Tipe',
      width: '130px',
      render: (row: Activity) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {ACTIVITY_TYPE_LABELS[row.activity_type] ?? row.activity_type}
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
      key: 'quadrant',
      header: 'Kuadran',
      width: '90px',
      render: (row: Activity) => row.quadrant ? <QuadrantBadge quadrant={row.quadrant} /> : <span>—</span>,
    },
    {
      key: 'timebox',
      header: 'Timebox',
      width: '120px',
      render: (row: Activity) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {row.timebox_date ?? '—'}
        </span>
      ),
    },
    {
      key: 'estimate',
      header: 'Estimasi',
      width: '90px',
      render: (row: Activity) => (
        <span style={{ fontSize: 'var(--font-size-sm)' }}>{fmtMinutes(row.estimate_minutes)}</span>
      ),
    },
  ]

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Aktivitas</h2>
          {activitiesState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{activities.length} aktivitas</p>
          )}
        </div>
        <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
          <Plus size={14} /> Tambah Aktivitas
        </Button>
      </div>

      <div className={styles.filterBar}>
        <Select
          options={ACTIVITY_TYPE_OPTIONS}
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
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

      {activitiesState.status === 'loading' && (
        <div>{Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} cols={6} />)}</div>
      )}

      {activitiesState.status === 'error' && (
        <ErrorState message={activitiesState.message} onRetry={reload} />
      )}

      {activitiesState.status === 'ok' && (
        <Table
          columns={columns}
          rows={activities}
          rowKey={r => r.id}
          onRowClick={row => navigate(`${moduleBasePath(module)}/activities/${row.id}`)}
          emptyState={
            hasFilters ? (
              <EmptyState
                title="Tidak ada aktivitas yang cocok"
                description="Coba ubah atau hapus filter."
                action={<Button variant="secondary" size="sm" onClick={clearFilters}>Hapus filter</Button>}
              />
            ) : (
              <EmptyState
                title="Belum ada aktivitas"
                description="Tambah aktivitas workspace pertama Anda."
                action={<Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>+ Tambah Aktivitas</Button>}
              />
            )
          }
        />
      )}

      <Drawer open={addOpen} title="Tambah Aktivitas" onClose={() => setAddOpen(false)}>
        <ActivityForm
          onSuccess={() => { setAddOpen(false); onMutate('Aktivitas berhasil ditambahkan') }}
          onCancel={() => setAddOpen(false)}
        />
      </Drawer>
    </div>
  )
}
