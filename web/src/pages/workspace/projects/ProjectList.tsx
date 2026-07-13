import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Search, Plus, Edit2 } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { projectsApi, categoriesApi } from '../../../api/workspace'
import type { Project } from '../../../api/workspace'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { Drawer } from '../../../components/Drawer/Drawer'
import { useToast } from '../../../components/Toast/Toast'
import { ProjectStatusBadge, fmtDate, PROJECT_STATUS_OPTIONS } from '../../domainUtils'
import { ProjectForm } from './ProjectForm'
import { useModule, moduleBasePath } from '../ModuleContext'
import styles from '../workspace.module.css'

const VALID_PROJECT_STATUSES = new Set(['', 'active', 'done', 'archived'])

function statusFromParams(params: URLSearchParams): string {
  const raw = params.get('status')
  if (raw === null) return 'active' // default: active-only, matches Overview's "Proyek Aktif"
  return VALID_PROJECT_STATUSES.has(raw) ? raw : 'active'
}

export function ProjectList() {
  const navigate = useNavigate()
  const module = useModule()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [search, setSearch] = useState('')
  const [searchParams, setSearchParams] = useSearchParams()
  const statusFilter = statusFromParams(searchParams)
  const [categoryFilter, setCategoryFilter] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [editProject, setEditProject] = useState<Project | null>(null)

  function setStatusFilter(value: string) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set('status', value)
    else next.set('status', '') // explicit "Semua status" — distinguish from "no param yet"
    setSearchParams(next)
  }

  const [projectsState, reload] = useApiData(
    (sig) => projectsApi.list({ module, status: statusFilter || undefined, category_id: categoryFilter ? Number(categoryFilter) : undefined }, sig),
    [rev, statusFilter, categoryFilter, module],
  )
  const [catsState] = useApiData((sig) => categoriesApi.list(module, sig), [module])

  const projects = projectsState.status === 'ok' ? projectsState.data.projects : []
  const categories = catsState.status === 'ok' ? catsState.data.categories : []

  const filtered = search
    ? projects.filter(p => p.name.toLowerCase().includes(search.toLowerCase()))
    : projects

  const hasFilters = !!(search || categoryFilter)

  function clearFilters() {
    setSearch('')
    setCategoryFilter('')
  }

  function onMutate(msg: string) {
    setRev(r => r + 1)
    showToast(msg, 'success')
  }

  const catOptions = [
    { value: '', label: 'Semua kategori' },
    ...categories.map(c => ({ value: String(c.id), label: c.name })),
  ]

  const columns = [
    {
      key: 'name',
      header: 'Nama',
      render: (row: Project) => <span style={{ fontWeight: 500 }}>{row.name}</span>,
    },
    {
      key: 'category',
      header: 'Kategori',
      width: '140px',
      render: (row: Project) => {
        const cat = categories.find(c => c.id === row.category_id)
        return <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>{cat?.name ?? '—'}</span>
      },
    },
    {
      key: 'status',
      header: 'Status',
      width: '110px',
      render: (row: Project) => <ProjectStatusBadge status={row.status} />,
    },
    {
      key: 'deadline',
      header: 'Deadline',
      width: '120px',
      render: (row: Project) => <span style={{ fontSize: 'var(--font-size-sm)' }}>{fmtDate(row.deadline)}</span>,
    },
    {
      key: 'tasks',
      header: 'Task',
      width: '80px',
      align: 'right' as const,
      render: (row: Project) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {row.tasks.filter(t => t.status !== 'done' && t.status !== 'archived').length}/{row.tasks.length}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      width: '48px',
      render: (row: Project) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={e => { e.stopPropagation(); setEditProject(row) }}
          title="Edit proyek"
        >
          <Edit2 size={13} />
        </Button>
      ),
    },
  ]

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Proyek</h2>
          {projectsState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{projects.length} proyek</p>
          )}
        </div>
        <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
          <Plus size={14} /> Tambah Proyek
        </Button>
      </div>

      <div className={styles.filterBar}>
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            placeholder="Cari proyek…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <Select
          options={PROJECT_STATUS_OPTIONS}
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
        />
        <Select
          options={catOptions}
          value={categoryFilter}
          onChange={e => setCategoryFilter(e.target.value)}
        />
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>Hapus filter</Button>
        )}
      </div>

      {projectsState.status === 'loading' && (
        <div>{Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} cols={6} />)}</div>
      )}

      {projectsState.status === 'error' && (
        <ErrorState message={projectsState.message} onRetry={reload} />
      )}

      {projectsState.status === 'ok' && (
        <Table
          columns={columns}
          rows={filtered}
          rowKey={r => r.id}
          onRowClick={row => navigate(`${moduleBasePath(module)}/projects/${row.id}`)}
          emptyState={
            hasFilters ? (
              <EmptyState
                title="Tidak ada proyek yang cocok"
                description="Coba ubah atau hapus filter."
                action={<Button variant="secondary" size="sm" onClick={clearFilters}>Hapus filter</Button>}
              />
            ) : (
              <EmptyState
                title="Belum ada proyek"
                description="Tambah proyek workspace pertama Anda."
                action={<Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>+ Tambah Proyek</Button>}
              />
            )
          }
        />
      )}

      <Drawer open={addOpen} title="Tambah Proyek" onClose={() => setAddOpen(false)}>
        <ProjectForm
          onSuccess={() => { setAddOpen(false); onMutate('Proyek berhasil ditambahkan') }}
          onCancel={() => setAddOpen(false)}
        />
      </Drawer>

      <Drawer open={!!editProject} title="Edit Proyek" onClose={() => setEditProject(null)}>
        {editProject && (
          <ProjectForm
            initial={editProject}
            onSuccess={() => { setEditProject(null); onMutate('Proyek berhasil diperbarui') }}
            onCancel={() => setEditProject(null)}
          />
        )}
      </Drawer>
    </div>
  )
}
