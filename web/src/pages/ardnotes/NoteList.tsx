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
import {
  type ContentMode, NOTE_ENTRY_TYPES, BLOG_ENTRY_TYPES,
  entryTypeLabel, MODE_COPY, newPath, detailPath,
} from './notesShared'
import styles from './ardnotes.module.css'
import { usePageTitle } from '../../shell/ShellTitleContext'

// Type filter only offers values that belong to the active workflow.
const NOTE_TYPE_FILTER_OPTIONS = [
  { value: '', label: 'Semua tipe' },
  { value: 'journal', label: 'Jurnal' },
  { value: 'diary', label: 'Diari' },
  { value: 'insight', label: 'Insight' },
  { value: 'technical', label: 'Teknis' },
]

const BLOG_TYPE_FILTER_OPTIONS = [
  { value: '', label: 'Semua tipe' },
  { value: 'draft_blog', label: 'Blog Draft' },
  { value: 'public_blog', label: 'Blog Publik' },
]

// Notes are internal-only, so the "Dipublikasikan" status is a Blog concern.
const NOTE_STATUS_OPTIONS = [
  { value: '', label: 'Semua status' },
  { value: 'draft', label: 'Draft' },
  { value: 'ready', label: 'Siap' },
  { value: 'archived', label: 'Diarsipkan' },
]

const BLOG_STATUS_OPTIONS = [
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

interface Props {
  mode: ContentMode
}

export function NoteList({ mode }: Props) {
  const navigate = useNavigate()
  const copy = MODE_COPY[mode]
  const isBlog = mode === 'blog'
  usePageTitle('Ardnotes', undefined, `${isBlog ? 'Blog' : 'Notes'} — Ardnotes`)
  const groupTypes = isBlog ? BLOG_ENTRY_TYPES : NOTE_ENTRY_TYPES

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
  // Workflow separation happens here: this list only ever shows its own
  // entry_type group, regardless of server-side filters.
  const notes = allNotes.filter(n => groupTypes.has(n.entry_type))

  const hasFilters = !!(entryType || status || visibility || q)

  function clearFilters() {
    setEntryType('')
    setStatus('')
    setVisibility('')
    setQ('')
    setSearchInput('')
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

  const statusColumn = {
    key: 'status',
    header: 'Status',
    width: '120px',
    render: (row: Note) => <Badge color={statusColor(row.status)}>{row.status}</Badge>,
  }

  const visibilityColumn = {
    key: 'visibility',
    header: 'Visibilitas',
    width: '100px',
    render: (row: Note) => (
      <Badge color={row.visibility === 'public' ? 'success' : 'default'}>{row.visibility}</Badge>
    ),
  }

  const columns = isBlog
    ? [baseColumns[0], statusColumn, visibilityColumn, baseColumns[1], baseColumns[2]]
    : [baseColumns[0], statusColumn, baseColumns[1], baseColumns[2]]

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>{copy.listTitle}</h2>
          {notesState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{notes.length} {copy.itemLabel}</p>
          )}
        </div>
        <Button variant="primary" size="sm" onClick={() => navigate(newPath(mode))}>
          + {copy.createLabel}
        </Button>
      </div>

      <div className={styles.filterBar}>
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            type="text"
            placeholder={isBlog ? 'Cari artikel…' : 'Cari catatan…'}
            value={searchInput}
            onChange={e => handleSearchChange(e.target.value)}
          />
        </div>
        <Select
          options={isBlog ? BLOG_TYPE_FILTER_OPTIONS : NOTE_TYPE_FILTER_OPTIONS}
          value={entryType}
          onChange={e => setEntryType(e.target.value)}
        />
        <Select
          options={isBlog ? BLOG_STATUS_OPTIONS : NOTE_STATUS_OPTIONS}
          value={status}
          onChange={e => setStatus(e.target.value)}
        />
        {isBlog && (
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
          onRowClick={row => navigate(detailPath(mode, row.id))}
          emptyState={
            hasFilters ? (
              <EmptyState
                title={isBlog ? 'Tidak ada artikel yang cocok' : 'Tidak ada catatan yang cocok'}
                description="Coba ubah atau hapus filter."
                action={<Button variant="secondary" size="sm" onClick={clearFilters}>Hapus filter</Button>}
              />
            ) : (
              <EmptyState
                title={copy.emptyTitle}
                description={copy.emptyDescription}
                action={<Button variant="primary" size="sm" onClick={() => navigate(newPath(mode))}>{copy.createLabel}</Button>}
              />
            )
          }
        />
      )}
    </div>
  )
}
