import { useMemo, useRef, useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, ChevronLeft, ChevronRight, Search as SearchIcon } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { workspaceItemsApi, projectsApi } from '../../../api/workspace'
import type { WorkspaceItem, Project } from '../../../api/workspace'
import { workspaceItemKey } from '../../../api/workspace'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { Drawer } from '../../../components/Drawer/Drawer'
import { useToast } from '../../../components/Toast/Toast'
import { TaskStatusBadge, DeferredInfo, TASK_STATUS_OPTIONS, fmtDate } from '../../domainUtils'
import { TaskForm } from '../tasks/TaskForm'
import { ActivityForm } from '../activities/ActivityForm'
import { useModule, moduleBasePath } from '../ModuleContext'
import {
  parseWorkspaceItemsQuery, serializeWorkspaceItemsQuery, DEFAULT_WORKSPACE_ITEMS_QUERY,
  type WorkspaceItemsQueryState,
} from './workspaceItemsQuery'
import styles from '../workspace.module.css'
import itemStyles from './WorkspaceItemsPage.module.css'

const ITEM_TYPE_OPTIONS = [
  { value: 'all', label: 'Semua Tipe' },
  { value: 'task', label: 'Task' },
  { value: 'activity', label: 'Activity' },
]

// "Terbuka" (status_group=open) sits alongside the exact statuses — picking
// it clears exact `status`, picking an exact status clears `status_group`.
// They're mutually exclusive by construction, never sent together.
const STATUS_SELECT_OPTIONS = [
  { value: '', label: 'Semua status' },
  { value: 'open', label: 'Terbuka' },
  ...TASK_STATUS_OPTIONS.filter(o => o.value !== ''),
]

const MODULE_LABELS: Record<string, string> = { workspace: 'Work', ardspace: 'Personal' }

const PAGE_SIZE = 25

export function WorkspaceItemsPage() {
  const navigate = useNavigate()
  const module = useModule()
  const base = moduleBasePath(module)
  const { showToast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [rev, setRev] = useState(0)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [addForm, setAddForm] = useState<'task' | 'activity' | null>(null)
  const [searchDraft, setSearchDraft] = useState('')
  const addMenuRef = useRef<HTMLDivElement>(null)

  const query = useMemo(() => parseWorkspaceItemsQuery(searchParams), [searchParams])

  useEffect(() => { setSearchDraft(query.search) }, [query.search])

  useEffect(() => {
    if (!addMenuOpen) return
    function onClickOutside(e: MouseEvent) {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) setAddMenuOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [addMenuOpen])

  function updateQuery(patch: Partial<WorkspaceItemsQueryState>, resetPage = true) {
    const next: WorkspaceItemsQueryState = { ...query, ...patch, page: resetPage ? 1 : (patch.page ?? query.page) }
    setSearchParams(serializeWorkspaceItemsQuery(next))
  }

  function clearFilters() {
    setSearchParams(serializeWorkspaceItemsQuery(DEFAULT_WORKSPACE_ITEMS_QUERY))
  }

  const hasFilters = !!(
    query.search || query.itemType !== 'all' || query.status || query.statusGroup || query.overdue
    || query.projectId || query.dateFrom || query.dateTo
  )

  const [itemsState, reload] = useApiData(
    (sig) => workspaceItemsApi.list({
      module,
      item_type: query.itemType,
      status: query.status || undefined,
      status_group: query.statusGroup || undefined,
      overdue: query.overdue || undefined,
      project_id: query.projectId ? Number(query.projectId) : undefined,
      search: query.search || undefined,
      date_from: query.dateFrom || undefined,
      date_to: query.dateTo || undefined,
      page: query.page,
      page_size: PAGE_SIZE,
    }, sig),
    [rev, module, query.itemType, query.status, query.statusGroup, query.overdue, query.projectId, query.search, query.dateFrom, query.dateTo, query.page],
  )
  const [projectsState] = useApiData(
    (sig) => projectsApi.list({ module, status: 'active' }, sig),
    [rev, module],
  )

  const items = itemsState.status === 'ok' ? itemsState.data.items : []
  const total = itemsState.status === 'ok' ? itemsState.data.total : 0
  const totalPages = itemsState.status === 'ok' ? itemsState.data.total_pages : 0
  const projects: Project[] = projectsState.status === 'ok' ? projectsState.data.projects : []

  const projectOptions = [
    { value: '', label: 'Semua Proyek' },
    ...projects.map(p => ({ value: String(p.id), label: p.name })),
  ]

  function openDetail(item: WorkspaceItem) {
    navigate(`${base}/${item.item_type === 'task' ? 'tasks' : 'activities'}/${item.id}`)
  }

  function onMutate(msg: string) {
    setRev(r => r + 1)
    showToast(msg, 'success')
  }

  const columns = [
    {
      key: 'type',
      header: 'Type',
      width: '90px',
      render: (row: WorkspaceItem) => (
        <span className={row.item_type === 'task' ? itemStyles.typeBadgeTask : itemStyles.typeBadgeActivity}>
          {row.item_type === 'task' ? 'Task' : 'Activity'}
        </span>
      ),
    },
    {
      key: 'title',
      header: 'Judul',
      render: (row: WorkspaceItem) => (
        <div>
          <div style={{ fontWeight: 500 }}>{row.title}</div>
          {row.status === 'deferred' && (
            <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
              <DeferredInfo originalScheduledDate={row.original_scheduled_date} rescheduledDate={row.rescheduled_date} />
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
      render: (row: WorkspaceItem) => <TaskStatusBadge status={row.status} />,
    },
    {
      key: 'module',
      header: 'Module',
      width: '90px',
      render: (row: WorkspaceItem) => <span style={{ fontSize: 'var(--font-size-sm)' }}>{MODULE_LABELS[row.module] ?? row.module}</span>,
    },
    {
      key: 'project',
      header: 'Proyek',
      width: '150px',
      render: (row: WorkspaceItem) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {row.item_type === 'task' ? (row.project_name ?? 'Tanpa Proyek') : '—'}
        </span>
      ),
    },
    {
      key: 'scheduled',
      header: 'Jadwal',
      width: '110px',
      render: (row: WorkspaceItem) => <span style={{ fontSize: 'var(--font-size-sm)' }}>{fmtDate(row.scheduled_date)}</span>,
    },
    {
      key: 'completed',
      header: 'Selesai',
      width: '110px',
      render: (row: WorkspaceItem) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {fmtDate(row.completed_at ? row.completed_at.slice(0, 10) : null)}
        </span>
      ),
    },
  ]

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Task & Activity</h2>
          {itemsState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{total} item</p>
          )}
        </div>
        <div className={itemStyles.addWrap} ref={addMenuRef}>
          <Button variant="primary" size="sm" onClick={() => setAddMenuOpen(o => !o)}>
            <Plus size={14} /> Tambah
          </Button>
          {addMenuOpen && (
            <div className={itemStyles.addMenu} role="menu">
              <button className={itemStyles.addMenuItem} role="menuitem" onClick={() => { setAddForm('task'); setAddMenuOpen(false) }}>
                Tambah Task
              </button>
              <button className={itemStyles.addMenuItem} role="menuitem" onClick={() => { setAddForm('activity'); setAddMenuOpen(false) }}>
                Tambah Activity
              </button>
            </div>
          )}
        </div>
      </div>

      <div className={styles.filterBar}>
        <div className={styles.searchWrap}>
          <SearchIcon size={14} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            placeholder="Cari task, activity, atau proyek…"
            value={searchDraft}
            onChange={e => setSearchDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') updateQuery({ search: searchDraft }) }}
            onBlur={() => updateQuery({ search: searchDraft })}
          />
        </div>
        <Select
          options={ITEM_TYPE_OPTIONS}
          value={query.itemType}
          onChange={e => updateQuery({ itemType: e.target.value as WorkspaceItemsQueryState['itemType'] })}
        />
        <Select
          options={STATUS_SELECT_OPTIONS}
          value={query.statusGroup === 'open' ? 'open' : query.status}
          onChange={e => {
            const value = e.target.value
            if (value === 'open') updateQuery({ status: '', statusGroup: 'open' })
            else updateQuery({ status: value, statusGroup: '' })
          }}
        />
        <Select
          options={projectOptions}
          value={query.projectId}
          onChange={e => updateQuery({ projectId: e.target.value })}
        />
        <input
          type="date"
          className={styles.dateInput}
          value={query.dateFrom}
          onChange={e => updateQuery({ dateFrom: e.target.value })}
          aria-label="Dari tanggal"
        />
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>—</span>
        <input
          type="date"
          className={styles.dateInput}
          value={query.dateTo}
          onChange={e => updateQuery({ dateTo: e.target.value })}
          aria-label="Sampai tanggal"
        />
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>Reset Filter</Button>
        )}
      </div>

      {query.overdue && (
        <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginTop: -8, marginBottom: 12 }}>
          Filter aktif: Task Terlambat
        </p>
      )}
      {query.statusGroup === 'open' && (
        <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginTop: -8, marginBottom: 12 }}>
          Terbuka = Siap Dikerjakan, Menunggu, Dikerjakan, Tertunda
        </p>
      )}

      {itemsState.status === 'loading' && (
        <div>{Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} cols={7} />)}</div>
      )}

      {itemsState.status === 'error' && (
        <ErrorState message="Task dan Activity gagal dimuat." onRetry={reload} />
      )}

      {itemsState.status === 'ok' && (
        <>
          <Table
            columns={columns}
            rows={items}
            rowKey={r => workspaceItemKey(r)}
            onRowClick={openDetail}
            emptyState={
              hasFilters ? (
                <EmptyState
                  title="Tidak ada item yang cocok dengan filter"
                  description="Coba ubah atau hapus filter."
                  action={<Button variant="secondary" size="sm" onClick={clearFilters}>Reset Filter</Button>}
                />
              ) : (
                <EmptyState
                  title="Belum ada Task atau Activity"
                  description="Tambah task atau activity pertama Anda."
                />
              )
            }
          />
          {items.length > 0 && (
            <div className={itemStyles.paginationBar}>
              <span>Halaman {query.page} dari {totalPages} · {total} item</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button
                  variant="secondary" size="sm"
                  disabled={query.page <= 1}
                  onClick={() => updateQuery({ page: query.page - 1 }, false)}
                >
                  <ChevronLeft size={14} /> Sebelumnya
                </Button>
                <Button
                  variant="secondary" size="sm"
                  disabled={query.page >= totalPages}
                  onClick={() => updateQuery({ page: query.page + 1 }, false)}
                >
                  Berikutnya <ChevronRight size={14} />
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Drawer open={addForm === 'task'} title="Tambah Task" onClose={() => setAddForm(null)}>
        <TaskForm
          projects={projects}
          onSuccess={() => { setAddForm(null); onMutate('Task berhasil ditambahkan') }}
          onCancel={() => setAddForm(null)}
        />
      </Drawer>
      <Drawer open={addForm === 'activity'} title="Tambah Activity" onClose={() => setAddForm(null)}>
        <ActivityForm
          onSuccess={() => { setAddForm(null); onMutate('Activity berhasil ditambahkan') }}
          onCancel={() => setAddForm(null)}
        />
      </Drawer>
    </div>
  )
}
