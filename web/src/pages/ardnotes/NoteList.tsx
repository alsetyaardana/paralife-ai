import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import { notesApi } from '../../api/notes'
import type { Note } from '../../api/notes'
import { Table } from '../../components/Table/Table'
import { Select } from '../../components/Select/Select'
import { Badge } from '../../components/Badge/Badge'
import { Button } from '../../components/Button/Button'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import { EmptyState } from '../../components/EmptyState/EmptyState'
import { fmtDate } from '../domainUtils'
import styles from './ardnotes.module.css'

const BLOG_TYPES = new Set(['draft_blog', 'public_blog'])
const NOTE_TYPES = new Set(['journal', 'reference', 'other'])

type TabView = 'all' | 'notes' | 'blog'

const ENTRY_TYPE_OPTIONS = [
  { value: '', label: 'Semua tipe' },
  { value: 'journal', label: 'Jurnal' },
  { value: 'draft_blog', label: 'Blog Draft' },
  { value: 'public_blog', label: 'Blog Publik' },
  { value: 'reference', label: 'Referensi' },
  { value: 'other', label: 'Lainnya' },
]

const STATUS_OPTIONS = [
  { value: '', label: 'Semua status' },
  { value: 'draft', label: 'Draft' },
  { value: 'ready', label: 'Siap' },
  { value: 'published', label: 'Dipublikasikan' },
  { value: 'archived', label: 'Diarsipkan' },
]

const VISIBILITY_OPTIONS = [
  { value: '', label: 'Semua visibilitas' },
  { value: 'internal', label: 'Internal' },
  { value: 'public', label: 'Publik' },
]

function statusColor(status: string): 'default' | 'success' | 'info' | 'warning' | 'danger' {
  if (status === 'published') return 'success'
  if (status === 'ready') return 'info'
  if (status === 'archived') return 'warning'
  return 'default'
}

function entryTypeLabel(t: string): string {
  const map: Record<string, string> = {
    journal: 'Jurnal',
    draft_blog: 'Blog Draft',
    public_blog: 'Blog Publik',
    reference: 'Referensi',
    other: 'Lainnya',
  }
  return map[t] ?? t
}

export function NoteList() {
  const navigate = useNavigate()
  const [tab, setTab] = useState<TabView>('all')
  const [entryType, setEntryType] = useState('')
  const [status, setStatus] = useState('')
  const [visibility, setVisibility] = useState('')
  const [q, setQ] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [notesState, reload] = useApiData(
    (sig) => notesApi.list({ entry_type: entryType || undefined, status: status || undefined, visibility: visibility || undefined, q: q || undefined }, sig),
    [entryType, status, visibility, q],
  )

  function handleSearchChange(v: string) {
    setSearchInput(v)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => setQ(v), 350)
  }

  const allNotes = notesState.status === 'ok' ? notesState.data.notes : []
  const notes = tab === 'notes'
    ? allNotes.filter(n => NOTE_TYPES.has(n.entry_type))
    : tab === 'blog'
    ? allNotes.filter(n => BLOG_TYPES.has(n.entry_type))
    : allNotes

  const hasFilters = !!(entryType || status || visibility || q)
  const isBlogTab = tab === 'blog'

  function clearFilters() {
    setEntryType('')
    setStatus('')
    setVisibility('')
    setQ('')
    setSearchInput('')
  }

  function switchTab(t: TabView) {
    setTab(t)
    setEntryType('')
  }

  const baseColumns = [
    {
      key: 'title',
      header: 'Judul',
      render: (row: Note) => <span style={{ fontWeight: 500 }}>{row.title}</span>,
    },
    {
      key: 'entry_type',
      header: 'Tipe',
      width: '120px',
      render: (row: Note) => (
        <span style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
          {entryTypeLabel(row.entry_type)}
        </span>
      ),
    },
    {
      key: 'note_date',
      header: 'Tanggal',
      width: '120px',
      render: (row: Note) => (
        <span style={{ fontSize: 'var(--font-size-sm)' }}>{fmtDate(row.note_date)}</span>
      ),
    },
  ]

  const blogOnlyColumns = [
    {
      key: 'status',
      header: 'Status',
      width: '120px',
      render: (row: Note) => <Badge color={statusColor(row.status)}>{row.status}</Badge>,
    },
    {
      key: 'visibility',
      header: 'Visibilitas',
      width: '100px',
      render: (row: Note) => (
        <Badge color={row.visibility === 'public' ? 'success' : 'default'}>{row.visibility}</Badge>
      ),
    },
  ]

  const columns = isBlogTab
    ? [baseColumns[0], ...blogOnlyColumns, baseColumns[1], baseColumns[2]]
    : tab === 'all'
    ? [baseColumns[0], { key: 'status', header: 'Status', width: '120px', render: (row: Note) => <Badge color={statusColor(row.status)}>{row.status}</Badge> }, baseColumns[1], baseColumns[2]]
    : baseColumns

  const TAB_LABELS: Record<TabView, string> = {
    all: 'Semua',
    notes: 'Notes',
    blog: 'Blog',
  }

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>{TAB_LABELS[tab]}</h2>
          {notesState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{notes.length} catatan</p>
          )}
        </div>
        <Button variant="primary" size="sm" onClick={() => navigate('/app/ardnotes/new')}>
          + Tulis Baru
        </Button>
      </div>

      <div className={styles.tabs}>
        {(['all', 'notes', 'blog'] as TabView[]).map(t => (
          <button
            key={t}
            className={`${styles.tab}${tab === t ? ` ${styles.active}` : ''}`}
            onClick={() => switchTab(t)}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      <div className={styles.filterBar}>
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            type="text"
            placeholder="Cari catatan…"
            value={searchInput}
            onChange={e => handleSearchChange(e.target.value)}
          />
        </div>
        {tab !== 'blog' && (
          <Select options={ENTRY_TYPE_OPTIONS} value={entryType} onChange={e => setEntryType(e.target.value)} />
        )}
        <Select options={STATUS_OPTIONS} value={status} onChange={e => setStatus(e.target.value)} />
        {tab === 'blog' && (
          <Select options={VISIBILITY_OPTIONS} value={visibility} onChange={e => setVisibility(e.target.value)} />
        )}
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>Hapus filter</Button>
        )}
      </div>

      {notesState.status === 'loading' && (
        <div>{Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} cols={5} />)}</div>
      )}

      {notesState.status === 'error' && (
        <ErrorState message={notesState.message} onRetry={reload} />
      )}

      {notesState.status === 'ok' && (
        <Table
          columns={columns}
          rows={notes}
          rowKey={r => r.id}
          onRowClick={row => navigate(`/app/ardnotes/${row.id}`)}
          emptyState={
            hasFilters ? (
              <EmptyState
                title="Tidak ada catatan yang cocok"
                description="Coba ubah atau hapus filter."
                action={<Button variant="secondary" size="sm" onClick={clearFilters}>Hapus filter</Button>}
              />
            ) : (
              <EmptyState
                title="Belum ada catatan"
                description="Mulai dengan menulis catatan baru."
                action={<Button variant="primary" size="sm" onClick={() => navigate('/app/ardnotes/new')}>Tulis Baru</Button>}
              />
            )
          }
        />
      )}
    </div>
  )
}
