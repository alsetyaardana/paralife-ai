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
import { dateRangeForScope, isValidCustomRange, type DateScope } from '../../dateUtils'
import { ActivityForm } from './ActivityForm'
import { useModule, moduleBasePath } from '../ModuleContext'
import styles from '../workspace.module.css'

const ACTIVITY_TYPE_OPTIONS = [
  { value: '', label: 'Semua tipe' },
  ...Object.entries(ACTIVITY_TYPE_LABELS).map(([value, label]) => ({ value, label })),
]

const DATE_SCOPE_OPTIONS = [
  { value: '', label: 'Semua tanggal' },
  { value: 'today', label: 'Hari Ini' },
  { value: 'week', label: 'Minggu Ini' },
  { value: 'month', label: 'Bulan Ini' },
  { value: 'custom', label: 'Rentang Kustom' },
]

export function ActivityList() {
  const navigate = useNavigate()
  const module = useModule()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [statusFilter, setStatusFilter] = useState('')
  const [quadrantFilter, setQuadrantFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [dateScope, setDateScope] = useState('')
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')
  const [customError, setCustomError] = useState('')
  const [addOpen, setAddOpen] = useState(false)

  function getDateParams(): { date_from?: string; date_to?: string } {
    if (!dateScope) return {}
    if (dateScope === 'custom') {
      if (isValidCustomRange(customFrom, customTo)) return { date_from: customFrom, date_to: customTo }
      return {}
    }
    const { from, to } = dateRangeForScope(dateScope as Exclude<DateScope, 'all'>)
    return { date_from: from, date_to: to }
  }

  const dateParams = getDateParams()

  const [activitiesState, reload] = useApiData(
    (sig) => activitiesApi.list({
      module,
      status: statusFilter || undefined,
      quadrant: quadrantFilter || undefined,
      ...dateParams,
    }, sig),
    [rev, statusFilter, quadrantFilter, dateScope, customFrom, customTo, module],
  )

  const allActivities = activitiesState.status === 'ok' ? activitiesState.data.activities : []
  // Archived items are historical record, not active workflow — hidden by default
  // unless the user explicitly filters for status=archived.
  const activities = allActivities
    .filter(a => statusFilter || a.status !== 'archived')
    .filter(a => !typeFilter || a.activity_type === typeFilter)

  const hasFilters = !!(statusFilter || quadrantFilter || typeFilter || dateScope)

  function clearFilters() {
    setStatusFilter('')
    setQuadrantFilter('')
    setTypeFilter('')
    setDateScope('')
    setCustomFrom('')
    setCustomTo('')
    setCustomError('')
  }

  function handleCustomFrom(v: string) {
    setCustomFrom(v)
    setCustomError(v && customTo && v > customTo ? 'Tanggal mulai harus sebelum tanggal akhir' : '')
  }

  function handleCustomTo(v: string) {
    setCustomTo(v)
    setCustomError(customFrom && v && customFrom > v ? 'Tanggal mulai harus sebelum tanggal akhir' : '')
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
        <Select
          options={DATE_SCOPE_OPTIONS}
          value={dateScope}
          onChange={e => { setDateScope(e.target.value); setCustomError('') }}
        />
        {dateScope === 'custom' && (
          <>
            <input
              type="date"
              className={styles.dateInput}
              value={customFrom}
              onChange={e => handleCustomFrom(e.target.value)}
              aria-label="Dari tanggal"
            />
            <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>—</span>
            <input
              type="date"
              className={styles.dateInput}
              value={customTo}
              onChange={e => handleCustomTo(e.target.value)}
              aria-label="Sampai tanggal"
            />
            {customError && (
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-danger)' }}>{customError}</span>
            )}
          </>
        )}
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
