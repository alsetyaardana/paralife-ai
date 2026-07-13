import { useMemo, useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Search as SearchIcon, Archive } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { reportApi, projectsApi, workspaceItemKey } from '../../../api/workspace'
import type { WorkspaceItem, ReportArchiveTarget } from '../../../api/workspace'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { Modal } from '../../../components/Modal/Modal'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { useToast } from '../../../components/Toast/Toast'
import { fmtDate } from '../../domainUtils'
import { useModule, moduleBasePath } from '../ModuleContext'
import { parseReportQuery, serializeReportQuery, resolveReportRange, DEFAULT_REPORT_QUERY, type ReportQueryState } from './reportQuery'
import styles from '../workspace.module.css'

const PAGE_SIZE = 25

const PERIOD_OPTIONS = [
  { value: 'this_week', label: 'Minggu Ini' },
  { value: 'last_week', label: 'Minggu Lalu' },
  { value: 'this_month', label: 'Bulan Ini' },
  { value: 'custom', label: 'Custom' },
]

const ITEM_TYPE_OPTIONS = [
  { value: 'all', label: 'Semua Tipe' },
  { value: 'task', label: 'Task' },
  { value: 'activity', label: 'Activity' },
]

const MODULE_LABELS: Record<string, string> = { workspace: 'Work', ardspace: 'Personal' }

function truncate(text: string | null, max = 80): string {
  if (!text) return '—'
  return text.length > max ? `${text.slice(0, max)}…` : text
}

export function ReportPage() {
  const navigate = useNavigate()
  const module = useModule()
  const base = moduleBasePath(module)
  const { showToast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const [rev, setRev] = useState(0)
  const [searchDraft, setSearchDraft] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [archiving, setArchiving] = useState(false)

  const query = useMemo(() => parseReportQuery(searchParams), [searchParams])
  const range = useMemo(() => resolveReportRange(query), [query])

  useEffect(() => { setSearchDraft(query.search) }, [query.search])
  useEffect(() => { setSelected(new Set()) }, [query.period, query.customFrom, query.customTo, query.itemType, query.projectId, query.search, query.page, module])

  function updateQuery(patch: Partial<ReportQueryState>, resetPage = true) {
    const next: ReportQueryState = { ...query, ...patch, page: resetPage ? 1 : (patch.page ?? query.page) }
    setSearchParams(serializeReportQuery(next))
  }

  function clearFilters() {
    setSearchParams(serializeReportQuery(DEFAULT_REPORT_QUERY))
  }

  const [reportState, reload] = useApiData(
    (sig) => reportApi.list({
      module,
      item_type: query.itemType,
      project_id: query.projectId ? Number(query.projectId) : undefined,
      search: query.search || undefined,
      date_from: range.from,
      date_to: range.to,
      page: query.page,
      page_size: PAGE_SIZE,
    }, sig),
    [rev, module, query.itemType, query.projectId, query.search, range.from, range.to, query.page],
  )
  const [projectsState] = useApiData(
    (sig) => projectsApi.list({ module }, sig),
    [rev, module],
  )

  const items = reportState.status === 'ok' ? reportState.data.items : []
  const total = reportState.status === 'ok' ? reportState.data.total : 0
  const totalPages = reportState.status === 'ok' ? reportState.data.total_pages : 0
  const projects = projectsState.status === 'ok' ? projectsState.data.projects : []

  const projectOptions = [
    { value: '', label: 'Semua Proyek' },
    ...projects.map(p => ({ value: String(p.id), label: p.name })),
  ]

  const hasFilters = !!(query.period !== 'this_week' || query.itemType !== 'all' || query.projectId || query.search)

  function onSelectRow(key: string | number, checked: boolean) {
    setSelected(prev => {
      const next = new Set(prev)
      if (checked) next.add(String(key))
      else next.delete(String(key))
      return next
    })
  }

  function onSelectAll(checked: boolean) {
    setSelected(checked ? new Set(items.map(i => workspaceItemKey(i))) : new Set())
  }

  const selectedItems = items.filter(i => selected.has(workspaceItemKey(i)))
  const selectedTaskCount = selectedItems.filter(i => i.item_type === 'task').length
  const selectedActivityCount = selectedItems.filter(i => i.item_type === 'activity').length

  async function confirmBulkArchive() {
    setArchiving(true)
    try {
      const targets: ReportArchiveTarget[] = selectedItems.map(i => ({ item_type: i.item_type, id: i.id }))
      const result = await reportApi.bulkArchive(targets)
      setConfirmOpen(false)
      setSelected(new Set())
      setRev(r => r + 1)
      if (result.failed_count === 0) {
        showToast(`${result.archived_count} item berhasil diarsipkan`, 'success')
      } else {
        showToast(`${result.archived_count} item berhasil diarsipkan, ${result.failed_count} item gagal`, 'error')
      }
    } catch {
      showToast('Gagal mengarsipkan item', 'error')
    } finally {
      setArchiving(false)
    }
  }

  const columns = [
    {
      key: 'type',
      header: 'Type',
      width: '80px',
      render: (row: WorkspaceItem) => (
        <span style={{ fontSize: 'var(--font-size-xs)', fontWeight: 600 }}>{row.item_type === 'task' ? 'Task' : 'Activity'}</span>
      ),
    },
    {
      key: 'title',
      header: 'Judul',
      render: (row: WorkspaceItem) => (
        <button
          style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'var(--color-primary)', cursor: 'pointer', textAlign: 'left' }}
          onClick={() => navigate(`${base}/${row.item_type === 'task' ? 'tasks' : 'activities'}/${row.id}`)}
        >
          {row.title}
        </button>
      ),
    },
    {
      key: 'completed',
      header: 'Selesai',
      width: '110px',
      render: (row: WorkspaceItem) => <span style={{ fontSize: 'var(--font-size-sm)' }}>{fmtDate(row.completed_at ? row.completed_at.slice(0, 10) : null)}</span>,
    },
    {
      key: 'project',
      header: 'Proyek',
      width: '150px',
      render: (row: WorkspaceItem) => (
        row.project_id != null ? (
          <button
            style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'var(--color-text-muted)', cursor: 'pointer', textDecoration: 'underline' }}
            onClick={() => navigate(`${base}/projects/${row.project_id}`)}
          >
            {row.project_name ?? 'Tanpa Proyek'}
          </button>
        ) : (
          <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>Tanpa Proyek</span>
        )
      ),
    },
    {
      key: 'module',
      header: 'Module',
      width: '90px',
      render: (row: WorkspaceItem) => <span style={{ fontSize: 'var(--font-size-sm)' }}>{MODULE_LABELS[row.module] ?? row.module}</span>,
    },
    {
      key: 'outcome',
      header: 'Outcome',
      render: (row: WorkspaceItem) => <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>{truncate(row.outcome_preview)}</span>,
    },
    {
      key: 'notes',
      header: 'Notes',
      render: (row: WorkspaceItem) => <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>{truncate(row.notes_preview)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      width: '90px',
      render: () => <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-success)', fontWeight: 600 }}>Selesai</span>,
    },
  ]

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Report</h2>
          {reportState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{total} item selesai pada periode ini</p>
          )}
        </div>
        {selected.size > 0 && (
          <Button variant="primary" size="sm" onClick={() => setConfirmOpen(true)}>
            <Archive size={14} /> Arsipkan ({selected.size})
          </Button>
        )}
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
          options={PERIOD_OPTIONS}
          value={query.period}
          onChange={e => updateQuery({ period: e.target.value as ReportQueryState['period'] })}
        />
        {query.period === 'custom' && (
          <>
            <input
              type="date"
              className={styles.dateInput}
              value={query.customFrom}
              onChange={e => updateQuery({ customFrom: e.target.value })}
              aria-label="Dari tanggal"
            />
            <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>—</span>
            <input
              type="date"
              className={styles.dateInput}
              value={query.customTo}
              onChange={e => updateQuery({ customTo: e.target.value })}
              aria-label="Sampai tanggal"
            />
          </>
        )}
        <Select
          options={ITEM_TYPE_OPTIONS}
          value={query.itemType}
          onChange={e => updateQuery({ itemType: e.target.value as ReportQueryState['itemType'] })}
        />
        <Select
          options={projectOptions}
          value={query.projectId}
          onChange={e => updateQuery({ projectId: e.target.value })}
        />
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>Reset Filter</Button>
        )}
      </div>

      {reportState.status === 'loading' && (
        <div>{Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} cols={8} />)}</div>
      )}

      {reportState.status === 'error' && (
        <ErrorState message="Workspace Report gagal dimuat." onRetry={reload} />
      )}

      {reportState.status === 'ok' && (
        <>
          <Table
            columns={columns}
            rows={items}
            rowKey={r => workspaceItemKey(r)}
            selectedKeys={selected}
            onSelectRow={onSelectRow}
            onSelectAll={onSelectAll}
            emptyState={
              hasFilters ? (
                <EmptyState
                  title="Belum ada Task atau Activity selesai pada periode ini"
                  description="Coba pilih periode lain: Minggu Lalu, Bulan Ini, atau Custom."
                  action={<Button variant="secondary" size="sm" onClick={clearFilters}>Reset Filter</Button>}
                />
              ) : (
                <EmptyState
                  title="Belum ada Task atau Activity selesai pada periode ini"
                  description="Coba pilih periode lain: Minggu Lalu, Bulan Ini, atau Custom."
                />
              )
            }
          />
          {items.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'var(--space-4)', fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
              <span>Halaman {query.page} dari {totalPages} · {total} item</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <Button variant="secondary" size="sm" disabled={query.page <= 1} onClick={() => updateQuery({ page: query.page - 1 }, false)}>Sebelumnya</Button>
                <Button variant="secondary" size="sm" disabled={query.page >= totalPages} onClick={() => updateQuery({ page: query.page + 1 }, false)}>Berikutnya</Button>
              </div>
            </div>
          )}
        </>
      )}

      <Modal open={confirmOpen} title="Arsipkan Item" onClose={() => setConfirmOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: 'var(--font-size-sm)' }}>
            Arsipkan {selectedTaskCount} Task dan {selectedActivityCount} Activity yang sudah direview?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={archiving}>Batal</Button>
            <Button variant="primary" onClick={confirmBulkArchive} disabled={archiving}>
              {archiving ? 'Mengarsipkan…' : 'Arsipkan'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
