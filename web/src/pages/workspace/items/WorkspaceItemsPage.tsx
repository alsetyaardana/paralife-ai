import { useMemo, useRef, useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, ChevronLeft, ChevronRight, Search as SearchIcon } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { workspaceItemsApi, projectsApi, tasksApi, activitiesApi } from '../../../api/workspace'
import type { WorkspaceItem, Project, Task, Activity } from '../../../api/workspace'
import { workspaceItemKey } from '../../../api/workspace'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { EditModal, type EditModalHandle } from '../../../components/EditModal/EditModal'
import { AttachmentPanel } from '../../../components/AttachmentPanel/AttachmentPanel'
import { Popover } from '../../../components/Popover/Popover'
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
//
// The default ('') option is labeled "Semua aktif", not "Semua status" —
// it never includes archived items (the backend excludes archived from the
// default predicate; see workspace/router.py `_task_items_query`/
// `_activity_items_query`). "Diarsipkan" below remains the only way to see
// archived items, via an exact status=archived request.
const STATUS_SELECT_OPTIONS = [
  { value: '', label: 'Semua aktif' },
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
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false)
  const addMenuRef = useRef<HTMLDivElement>(null)

  const [editingItem, setEditingItem] = useState<WorkspaceItem | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null)
  const [createdTask, setCreatedTask] = useState<Task | null>(null)
  const [createdActivity, setCreatedActivity] = useState<Activity | null>(null)
  const [editingLoading, setEditingLoading] = useState(false)
  const [taskDirty, setTaskDirty] = useState(false)
  const [activityDirty, setActivityDirty] = useState(false)
  const taskModalRef = useRef<EditModalHandle>(null)
  const activityModalRef = useRef<EditModalHandle>(null)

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
    // Always derive from React Router's latest URL value. Two quick control
    // changes can otherwise spread the same stale render snapshot and make
    // the second change discard the first.
    setSearchParams((currentParams) => {
      const current = parseWorkspaceItemsQuery(currentParams)
      const next: WorkspaceItemsQueryState = {
        ...current,
        ...patch,
        page: resetPage ? 1 : (patch.page ?? current.page),
      }
      return serializeWorkspaceItemsQuery(next)
    })
  }

  function clearFilters() {
    setSearchParams(serializeWorkspaceItemsQuery(DEFAULT_WORKSPACE_ITEMS_QUERY))
  }

  const hasFilters = !!(
    query.search || query.itemType !== 'all' || query.status || query.statusGroup || query.overdue
    || query.projectId || query.dateFrom || query.dateTo
  )
  // Only secondary/overflow filters count here — primary filters (Search,
  // Type, Status, Project, Date) are always visible and don't need a count.
  const secondaryFilterCount = query.overdue ? 1 : 0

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
    setCreatedTask(null)
    setCreatedActivity(null)
    setEditingItem(item)
  }

  useEffect(() => {
    if (!editingItem) { setEditingTask(null); setEditingActivity(null); return }
    let cancelled = false
    setEditingLoading(true)
    const request = editingItem.item_type === 'task' ? tasksApi.get(editingItem.id) : activitiesApi.get(editingItem.id)
    request
      .then((data) => {
        if (cancelled) return
        if (editingItem.item_type === 'task') setEditingTask(data as Task)
        else setEditingActivity(data as Activity)
      })
      .catch(() => {
        if (cancelled) return
        showToast(`Gagal memuat ${editingItem.item_type === 'task' ? 'task' : 'activity'}`, 'error')
        setEditingItem(null)
      })
      .finally(() => { if (!cancelled) setEditingLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingItem])

  function closeEditor() {
    setAddForm(null)
    setEditingItem(null)
    setCreatedTask(null)
    setCreatedActivity(null)
    setTaskDirty(false)
    setActivityDirty(false)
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
          <Button type="button" variant="primary" size="sm" onClick={() => setAddMenuOpen(o => !o)}>
            <Plus size={14} /> Tambah
          </Button>
          {addMenuOpen && (
            <div className={itemStyles.addMenu} role="menu">
              <button type="button" className={itemStyles.addMenuItem} role="menuitem" onClick={() => { setCreatedTask(null); setAddForm('task'); setAddMenuOpen(false) }}>
                Tambah Task
              </button>
              <button type="button" className={itemStyles.addMenuItem} role="menuitem" onClick={() => { setCreatedActivity(null); setAddForm('activity'); setAddMenuOpen(false) }}>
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
        <div className={itemStyles.addWrap}>
          <Button type="button" variant="secondary" size="sm" onClick={() => setMoreFiltersOpen(o => !o)}>
            More Filters{secondaryFilterCount > 0 ? ` (${secondaryFilterCount})` : ''}
          </Button>
          <Popover open={moreFiltersOpen} onClose={() => setMoreFiltersOpen(false)} anchorLabel="More Filters">
            <label className={itemStyles.moreFiltersRow}>
              <input
                type="checkbox"
                checked={query.overdue}
                disabled={query.itemType !== 'task'}
                onChange={e => updateQuery({ overdue: e.target.checked })}
              />
              Task Terlambat (overdue)
            </label>
            {query.itemType !== 'task' && (
              <p className={styles.formHint}>Pilih Type = Task untuk mengaktifkan filter ini.</p>
            )}
          </Popover>
        </div>
        {hasFilters && (
          <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>Reset Filter</Button>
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
                  action={<Button type="button" variant="secondary" size="sm" onClick={clearFilters}>Reset Filter</Button>}
                />
              ) : (
                <EmptyState
                  title="Belum ada Task atau Activity"
                  description="Item aktif tidak ditemukan. Item yang sudah diarsipkan tetap tersedia melalui filter status."
                  action={(
                    <Button type="button" variant="secondary" size="sm" onClick={() => updateQuery({ status: 'archived' })}>
                      Tampilkan Diarsipkan
                    </Button>
                  )}
                />
              )
            }
          />
          {items.length > 0 && (
            <div className={itemStyles.paginationBar}>
              <span>Halaman {query.page} dari {totalPages} · {total} item</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button
                  type="button"
                  variant="secondary" size="sm"
                  disabled={query.page <= 1}
                  onClick={() => updateQuery({ page: query.page - 1 }, false)}
                >
                  <ChevronLeft size={14} /> Sebelumnya
                </Button>
                <Button
                  type="button"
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

      <EditModal
        ref={taskModalRef}
        open={addForm === 'task' || editingItem?.item_type === 'task'}
        title={editingItem ? 'Edit Task' : 'Tambah Task'}
        isDirty={taskDirty}
        onClose={closeEditor}
      >
        {editingItem ? (
          editingLoading || !editingTask ? (
            <p>Memuat task…</p>
          ) : (
            <>
              <div className={itemStyles.detailLinkRow}>
                <button type="button" className={itemStyles.detailLink} onClick={() => navigate(`${base}/tasks/${editingItem.id}`)}>
                  Buka halaman detail →
                </button>
              </div>
              <TaskForm
                key={editingTask.id}
                projects={projects}
                initial={editingTask}
                twoColumn
                saveAndClose
                onDirtyChange={setTaskDirty}
                onSavedStayOpen={(saved) => { setEditingTask(saved); onMutate('Task berhasil disimpan') }}
                onSuccess={() => { closeEditor(); onMutate('Task berhasil disimpan') }}
                onCancel={() => taskModalRef.current?.requestClose()}
              />
              <AttachmentPanel entityType="task" entityId={editingItem.id} />
            </>
          )
        ) : (
          <>
            <TaskForm
              projects={projects}
              twoColumn
              saveAndClose
              onDirtyChange={setTaskDirty}
              onSavedStayOpen={(saved) => { setCreatedTask(saved); onMutate('Task berhasil ditambahkan') }}
              onSuccess={() => { closeEditor(); onMutate('Task berhasil ditambahkan') }}
              onCancel={() => taskModalRef.current?.requestClose()}
            />
            {createdTask ? (
              <AttachmentPanel entityType="task" entityId={createdTask.id} />
            ) : (
              <div className={itemStyles.attachmentPending}>
                <strong>Lampiran tersedia setelah Task disimpan.</strong>
                <span>Pilih Simpan untuk membuat Task tanpa menutup editor, lalu upload lampiran di sini.</span>
              </div>
            )}
          </>
        )}
      </EditModal>

      <EditModal
        ref={activityModalRef}
        open={addForm === 'activity' || editingItem?.item_type === 'activity'}
        title={editingItem ? 'Edit Aktivitas' : 'Tambah Activity'}
        isDirty={activityDirty}
        onClose={closeEditor}
      >
        {editingItem ? (
          editingLoading || !editingActivity ? (
            <p>Memuat aktivitas…</p>
          ) : (
            <>
              <div className={itemStyles.detailLinkRow}>
                <button type="button" className={itemStyles.detailLink} onClick={() => navigate(`${base}/activities/${editingItem.id}`)}>
                  Buka halaman detail →
                </button>
              </div>
              <ActivityForm
                key={editingActivity.id}
                initial={editingActivity}
                twoColumn
                saveAndClose
                onDirtyChange={setActivityDirty}
                onSavedStayOpen={(saved) => { setEditingActivity(saved); onMutate('Aktivitas berhasil disimpan') }}
                onSuccess={() => { closeEditor(); onMutate('Aktivitas berhasil disimpan') }}
                onCancel={() => activityModalRef.current?.requestClose()}
              />
              <AttachmentPanel entityType="activity" entityId={editingItem.id} />
            </>
          )
        ) : (
          <>
            <ActivityForm
              twoColumn
              saveAndClose
              onDirtyChange={setActivityDirty}
              onSavedStayOpen={(saved) => { setCreatedActivity(saved); onMutate('Aktivitas berhasil ditambahkan') }}
              onSuccess={() => { closeEditor(); onMutate('Aktivitas berhasil ditambahkan') }}
              onCancel={() => activityModalRef.current?.requestClose()}
            />
            {createdActivity ? (
              <AttachmentPanel entityType="activity" entityId={createdActivity.id} />
            ) : (
              <div className={itemStyles.attachmentPending}>
                <strong>Lampiran tersedia setelah Activity disimpan.</strong>
                <span>Pilih Simpan untuk membuat Activity tanpa menutup editor, lalu upload lampiran di sini.</span>
              </div>
            )}
          </>
        )}
      </EditModal>
    </div>
  )
}
