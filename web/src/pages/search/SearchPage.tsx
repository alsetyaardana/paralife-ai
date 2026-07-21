import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Search, X, FolderOpen, CheckSquare, Zap, MapPin, RefreshCw, BookOpen, ChevronLeft, ChevronRight } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import { useDebounce } from '../../hooks/useDebounce'
import { searchApi, type SearchResult } from '../../api/search'
import { Badge } from '../../components/Badge/Badge'
import { Button } from '../../components/Button/Button'
import { Select } from '../../components/Select/Select'
import { EmptyState } from '../../components/EmptyState/EmptyState'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import { PageTitle } from '../../shell/ShellTitleContext'
import { TASK_STATUS_LABELS, PROJECT_STATUS_LABELS, fmtDate } from '../domainUtils'
import { parseSearchQuery, serializeSearchQuery, type SearchQueryState } from './searchQuery'
import styles from './SearchPage.module.css'

const PAGE_SIZE = 20

const ENTITY_OPTIONS = [
  { value: '', label: 'Semua tipe' },
  { value: 'project', label: 'Proyek' },
  { value: 'task', label: 'Task' },
  { value: 'activity', label: 'Aktivitas' },
  { value: 'area', label: 'Area' },
  { value: 'routine', label: 'Rutinitas' },
  { value: 'playbook', label: 'Playbook' },
  { value: 'note', label: 'Catatan' },
]

const ENTITY_LABELS: Record<string, string> = {
  project: 'Proyek', task: 'Task', activity: 'Aktivitas',
  area: 'Area', routine: 'Rutinitas', playbook: 'Playbook', note: 'Catatan',
}

const MODULE_LABELS: Record<string, string> = {
  workspace: 'Work', ardspace: 'Personal', ardnotes: 'Ardnotes', '': '—',
}

const ENTITY_ICONS: Record<string, React.ElementType> = {
  project: FolderOpen, task: CheckSquare, activity: Zap,
  area: MapPin, routine: RefreshCw, note: BookOpen,
}

const STATUS_LABELS: Record<string, string> = { ...TASK_STATUS_LABELS, ...PROJECT_STATUS_LABELS }

const STATUS_COLOR: Record<string, 'success' | 'info' | 'warning' | 'default' | 'danger'> = {
  active: 'info', done: 'success', archived: 'default',
  todo: 'default', pending: 'warning', doing: 'info', deferred: 'danger', paused: 'warning',
  draft: 'default', published: 'success',
}

export function SearchPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const query = useMemo(() => parseSearchQuery(searchParams), [searchParams])
  // Lazily hydrate from the URL on mount — starting from '' would otherwise
  // cause the debounce-commit effect below to immediately overwrite a
  // pre-existing ?q= with an empty string before this ever synced.
  const [inputValue, setInputValue] = useState(() => query.q)
  const inputRef = useRef<HTMLInputElement>(null)

  const debouncedQ = useDebounce(inputValue, 300)

  // Keep the visible input in sync with the URL (e.g. browser back/forward)
  // without fighting the user's own typing.
  useEffect(() => { setInputValue(query.q) }, [query.q])

  function updateQuery(patch: Partial<SearchQueryState>, resetPage = true) {
    const next: SearchQueryState = { ...query, ...patch, page: resetPage ? 1 : (patch.page ?? query.page) }
    setSearchParams(serializeSearchQuery(next))
  }

  // Commit the debounced typed value to the URL — this is what actually
  // triggers a new search request once the 300ms settles.
  useEffect(() => {
    if (debouncedQ === query.q) return
    updateQuery({ q: debouncedQ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ])

  const hasQuery = query.q.trim().length >= 2

  const [state, reload] = useApiData(
    (sig) => hasQuery
      ? searchApi.search(query.q.trim(), {
          entity_type: query.itemType || undefined,
          include_completed: query.includeCompleted,
          include_archived: query.includeArchived,
          page: query.page,
          page_size: PAGE_SIZE,
        }, sig)
      : Promise.resolve({ query: query.q, page: 1, page_size: PAGE_SIZE, total: 0, total_pages: 0, results: [] }),
    [hasQuery, query.q, query.itemType, query.includeCompleted, query.includeArchived, query.page],
  )

  function handleResultClick(result: SearchResult) {
    if (result.route) navigate(result.route)
  }

  function clearSearch() {
    setInputValue('')
    updateQuery({ q: '' })
    inputRef.current?.focus()
  }

  const results = state.status === 'ok' ? state.data.results : []
  const total = state.status === 'ok' ? state.data.total : 0
  const totalPages = state.status === 'ok' ? state.data.total_pages : 0

  const filterSummary = query.includeCompleted && query.includeArchived
    ? 'Pencarian mencakup seluruh item, termasuk selesai dan arsip.'
    : !query.includeCompleted && !query.includeArchived
      ? 'Mencari item aktif saja — selesai dan arsip tidak disertakan.'
      : !query.includeCompleted
        ? 'Mencari item aktif dan diarsipkan — selesai tidak disertakan.'
        : 'Mencari item aktif dan selesai — arsip tidak disertakan.'

  return (
    <>
      <PageTitle title="Cari" />
      <div className={styles.root}>
        {/* Search form */}
        <div className={styles.searchBar}>
          <div className={styles.inputWrap}>
            <Search size={20} className={styles.searchIcon} />
            <input
              ref={inputRef}
              className={styles.searchInput}
              type="text"
              value={inputValue}
              onChange={e => setInputValue(e.target.value)}
              placeholder="Cari task, activity, project, catatan, atau outcome…"
              aria-label="Cari"
              autoFocus
            />
            {inputValue && (
              <button className={styles.clearButton} onClick={clearSearch} aria-label="Hapus pencarian" type="button">
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Filters */}
        <div className={styles.filters}>
          <Select
            label=""
            value={query.itemType}
            onChange={e => updateQuery({ itemType: e.target.value })}
            options={ENTITY_OPTIONS}
            aria-label="Tipe"
          />
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={query.includeCompleted}
              onChange={e => updateQuery({ includeCompleted: e.target.checked })}
            />
            <span>Sertakan selesai</span>
          </label>
          <label className={styles.toggle}>
            <input
              type="checkbox"
              checked={query.includeArchived}
              onChange={e => updateQuery({ includeArchived: e.target.checked })}
            />
            <span>Sertakan diarsipkan</span>
          </label>
        </div>

        {hasQuery && <p className={styles.filterSummary}>{filterSummary}</p>}

        {/* Results */}
        <div className={styles.results}>
          {!hasQuery && (
            <EmptyState
              title="Ketik kata kunci untuk mencari"
              description="Ketik kata kunci untuk mencari Task, Activity, Project, catatan, atau outcome."
            />
          )}

          {hasQuery && state.status === 'loading' && (
            <div className={styles.resultList}>
              {Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)}
            </div>
          )}

          {hasQuery && state.status === 'error' && (
            <ErrorState message="Pencarian gagal dimuat." onRetry={reload} />
          )}

          {hasQuery && state.status === 'ok' && results.length === 0 && (
            <EmptyState
              title="Tidak ada hasil yang cocok dengan pencarian dan filter saat ini"
              description="Periksa kata kunci, atau sertakan kembali selesai/arsip yang dinonaktifkan."
              action={
                (!query.includeCompleted || !query.includeArchived) ? (
                  <Button variant="secondary" size="sm" onClick={() => updateQuery({ includeCompleted: true, includeArchived: true })}>
                    Reset Filter
                  </Button>
                ) : undefined
              }
            />
          )}

          {hasQuery && state.status === 'ok' && results.length > 0 && (
            <>
              <p className={styles.resultCount}>{total} hasil ditemukan untuk &quot;{query.q}&quot;</p>
              <div className={styles.resultList}>
                {results.map((r) => {
                  const Icon = ENTITY_ICONS[r.entity_type] ?? Search
                  const statusColor = STATUS_COLOR[r.status] ?? 'default'
                  const statusLabel = STATUS_LABELS[r.status] ?? r.status
                  const snippet = r.content && r.content !== r.title ? r.content : r.subtitle
                  return (
                    <button
                      key={`${r.entity_type}-${r.id}`}
                      className={[styles.resultCard, r.route ? styles.clickable : ''].join(' ')}
                      onClick={() => handleResultClick(r)}
                      disabled={!r.route}
                    >
                      <Icon size={16} className={styles.resultIcon} />
                      <div className={styles.resultBody}>
                        <p className={styles.resultTitle}>{r.title}</p>
                        {snippet && <p className={styles.resultSubtitle}>{snippet}</p>}
                        {r.completed_at && (r.status === 'done' || r.status === 'archived') && (
                          <p className={styles.resultCompleted}>Selesai {fmtDate(r.completed_at.slice(0, 10))}</p>
                        )}
                      </div>
                      <div className={styles.resultMeta}>
                        <Badge color="default">
                          {r.entity_type === 'note' && r.content_kind === 'blog'
                            ? 'Artikel'
                            : (ENTITY_LABELS[r.entity_type] ?? r.entity_type)}
                        </Badge>
                        {r.module && r.module !== 'ardnotes' && (
                          <Badge color="default">{MODULE_LABELS[r.module] ?? r.module}</Badge>
                        )}
                        {r.status === 'archived' ? (
                          <Badge color="default">Diarsipkan</Badge>
                        ) : (
                          <Badge color={statusColor}>{statusLabel}</Badge>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
              {totalPages > 1 && (
                <div className={styles.paginationBar}>
                  <span>Halaman {query.page} dari {totalPages} · {total} hasil</span>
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
        </div>
      </div>
    </>
  )
}
