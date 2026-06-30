import { useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, FolderOpen, CheckSquare, Zap, MapPin, RefreshCw, BookOpen } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import { searchApi, type SearchResult } from '../../api/search'
import { Badge } from '../../components/Badge/Badge'
import { Button } from '../../components/Button/Button'
import { Select } from '../../components/Select/Select'
import { EmptyState } from '../../components/EmptyState/EmptyState'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import { PageTitle } from '../../shell/ShellTitleContext'
import styles from './SearchPage.module.css'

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

const MODULE_LABELS: Record<string, string> = {
  workspace: 'Workspace', ardspace: 'Ardspace', ardnotes: 'Ardnotes', '': '—',
}

const ENTITY_ICONS: Record<string, React.ElementType> = {
  project: FolderOpen, task: CheckSquare, activity: Zap,
  area: MapPin, routine: RefreshCw, note: BookOpen,
}

const STATUS_COLOR: Record<string, 'success' | 'info' | 'warning' | 'default' | 'danger'> = {
  active: 'info', done: 'success', archived: 'default',
  todo: 'warning', doing: 'info', paused: 'warning',
  draft: 'default', published: 'success',
}

export function SearchPage() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [committedQuery, setCommittedQuery] = useState('')
  const [entityType, setEntityType] = useState('')
  const [includeArchived, setIncludeArchived] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const [state, reload] = useApiData(
    useCallback((sig: AbortSignal) => {
      if (committedQuery.length < 2) return Promise.resolve({ query: committedQuery, total: 0, results: [] })
      return searchApi.search(committedQuery, { include_archived: includeArchived, entity_type: entityType || undefined, limit: 50 }, sig)
    }, [committedQuery, includeArchived, entityType]),
    [committedQuery, includeArchived, entityType],
  )

  function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    setCommittedQuery(query.trim())
  }

  function handleResultClick(result: SearchResult) {
    if (result.route) navigate(result.route)
  }

  const results = state.status === 'ok' ? state.data.results : []
  const total = state.status === 'ok' ? state.data.total : 0
  const hasQuery = committedQuery.length >= 2

  return (
    <>
      <PageTitle title="Cari" />
      <div className={styles.root}>
        {/* Search form */}
        <form className={styles.searchBar} onSubmit={handleSearch}>
          <div className={styles.inputWrap}>
            <Search size={18} className={styles.searchIcon} />
            <input
              ref={inputRef}
              className={styles.searchInput}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Cari proyek, task, aktivitas, area, rutinitas, catatan…"
              autoFocus
            />
          </div>
          <Button type="submit" variant="primary">Cari</Button>
        </form>

        {/* Filters */}
        <div className={styles.filters}>
          <Select
            label=""
            value={entityType}
            onChange={e => setEntityType(e.target.value)}
            options={ENTITY_OPTIONS}
          />
          <label className={styles.archivedToggle}>
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={e => {
                setIncludeArchived(e.target.checked)
                if (committedQuery.length >= 2) reload()
              }}
            />
            <span>Termasuk diarsipkan &amp; selesai</span>
          </label>
        </div>

        {/* Results */}
        <div className={styles.results}>
          {!hasQuery && (
            <EmptyState
              title="Masukkan kata kunci"
              description="Cari minimal 2 karakter untuk menemukan proyek, task, aktivitas, area, rutinitas, dan catatan."
            />
          )}

          {hasQuery && state.status === 'loading' && (
            <div className={styles.resultList}>
              {Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)}
            </div>
          )}

          {hasQuery && state.status === 'error' && (
            <ErrorState message={state.message} onRetry={reload} />
          )}

          {hasQuery && state.status === 'ok' && results.length === 0 && (
            <EmptyState
              title="Tidak ditemukan"
              description={`Tidak ada hasil untuk "${committedQuery}"${!includeArchived ? ' — coba aktifkan "Termasuk diarsipkan & selesai"' : ''}.`}
            />
          )}

          {hasQuery && state.status === 'ok' && results.length > 0 && (
            <>
              <p className={styles.resultCount}>{total} hasil ditemukan untuk "{committedQuery}"</p>
              <div className={styles.resultList}>
                {results.map((r) => {
                  const Icon = ENTITY_ICONS[r.entity_type] ?? Search
                  const statusColor = STATUS_COLOR[r.status] ?? 'default'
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
                        {r.subtitle && <p className={styles.resultSubtitle}>{r.subtitle}</p>}
                      </div>
                      <div className={styles.resultMeta}>
                        <Badge color="default">{r.entity_type}</Badge>
                        {r.module && r.module !== 'ardnotes' && (
                          <Badge color="default">{MODULE_LABELS[r.module] ?? r.module}</Badge>
                        )}
                        <Badge color={statusColor}>{r.status}</Badge>
                      </div>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}
