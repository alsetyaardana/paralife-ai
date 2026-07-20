import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { useDebounce } from '../../hooks/useDebounce'
import type { RelationOption, RelationOptionsResponse } from '../../api/workspace'
import styles from './RelationCombobox.module.css'

interface RelationComboboxProps {
  /** Selected id as a string, or '' for none. */
  value: string
  onChange: (value: string, label: string) => void
  /** Label of the currently selected value — passed by the caller from data
   * it already has (e.g. task.project_name) so the selected option is always
   * visible without a dedicated detail fetch, even when it isn't on the
   * first fetched page. */
  selectedLabel?: string | null
  fetchPage: (params: { search: string; page: number; page_size: number }, signal: AbortSignal) => Promise<RelationOptionsResponse>
  placeholder?: string
  emptyOptionLabel?: string
  disabled?: boolean
  'aria-label'?: string
  pageSize?: number
}

const FALLBACK_LABEL = 'Item terpilih'

export const RelationCombobox = forwardRef<HTMLInputElement, RelationComboboxProps>(function RelationCombobox({
  value, onChange, selectedLabel, fetchPage, placeholder = 'Cari...', emptyOptionLabel = '(Tidak ada)',
  disabled, pageSize = 20, ...rest
}, forwardedRef) {
  const [open, setOpen] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebounce(searchInput, 300)
  const [page, setPage] = useState(1)
  const [items, setItems] = useState<RelationOption[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [status, setStatus] = useState<'idle' | 'loading' | 'loadingMore' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')
  const [highlighted, setHighlighted] = useState(0)

  const requestIdRef = useRef(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useImperativeHandle(forwardedRef, () => inputRef.current as HTMLInputElement)

  const selectedItem = items.find(i => String(i.id) === value)
  const displayLabel = value === '' ? '' : (selectedItem?.name ?? selectedLabel ?? FALLBACK_LABEL)

  function load(nextPage: number, search: string, append: boolean) {
    const requestId = ++requestIdRef.current
    setStatus(append ? 'loadingMore' : 'loading')
    setErrorMessage('')
    const controller = new AbortController()
    fetchPage({ search, page: nextPage, page_size: pageSize }, controller.signal)
      .then((res) => {
        if (requestId !== requestIdRef.current) return
        setItems(prev => {
          const merged = append ? [...prev, ...res.items] : res.items
          const seen = new Set<number>()
          return merged.filter(i => (seen.has(i.id) ? false : (seen.add(i.id), true)))
        })
        setHasMore(res.has_more)
        setPage(res.page)
        setStatus('idle')
        setHighlighted(0)
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return
        if (controller.signal.aborted) return
        setStatus('error')
        setErrorMessage(err instanceof Error ? err.message : 'Gagal memuat opsi')
      })
    return () => controller.abort()
  }

  // Lazy fetch: only once the dropdown is actually opened, and again whenever
  // the (debounced) search text changes while it's open.
  useEffect(() => {
    if (!open) return
    return load(1, debouncedSearch, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, debouncedSearch])

  useEffect(() => {
    if (!open) return
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [open])

  function openDropdown() {
    if (disabled || open) return
    setSearchInput('')
    setOpen(true)
  }

  function selectItem(item: RelationOption) {
    onChange(String(item.id), item.name)
    setOpen(false)
    inputRef.current?.blur()
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); openDropdown() }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlighted(h => Math.min(h + 1, items.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlighted(h => Math.max(h - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const item = items[highlighted]
      if (item) selectItem(item)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
      inputRef.current?.blur()
    }
  }

  return (
    <div className={styles.wrapper} ref={containerRef}>
      <input
        ref={inputRef}
        className={styles.input}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-label={rest['aria-label']}
        placeholder={placeholder}
        value={open ? searchInput : displayLabel}
        // Opens on mouse interaction, not on every `focus` event — a bare
        // `focus` also fires from a wrapping modal's initial
        // autofocus-first-element behavior, which would otherwise blow away
        // the hydrated selected label the instant the modal opens (before
        // the user has done anything). Keyboard users can still open it
        // explicitly via ArrowDown/Enter, handled in onKeyDown below.
        onMouseDown={openDropdown}
        onChange={e => setSearchInput(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={disabled}
        autoComplete="off"
      />
      {open && (
        <div className={styles.panel} role="listbox">
          {value !== '' && (
            <button
              type="button"
              className={styles.option}
              onMouseDown={e => e.preventDefault()}
              onClick={() => { onChange('', ''); setOpen(false); inputRef.current?.blur() }}
            >
              {emptyOptionLabel}
            </button>
          )}
          {status === 'loading' && <div className={styles.statusRow}>Memuat...</div>}
          {status === 'error' && (
            <div className={styles.statusRow}>
              <span className={styles.errorText}>{errorMessage}</span>
              <button type="button" className={styles.retryButton} onMouseDown={e => e.preventDefault()} onClick={() => load(1, debouncedSearch, false)}>
                Coba lagi
              </button>
            </div>
          )}
          {status !== 'loading' && status !== 'error' && items.length === 0 && (
            <div className={styles.statusRow}>Tidak ada hasil</div>
          )}
          {status !== 'loading' && items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={String(item.id) === value}
              className={[styles.option, idx === highlighted ? styles.optionHighlighted : ''].join(' ')}
              onMouseDown={e => e.preventDefault()}
              onMouseEnter={() => setHighlighted(idx)}
              onClick={() => selectItem(item)}
            >
              {item.name}
            </button>
          ))}
          {status !== 'loading' && hasMore && (
            <button
              type="button"
              className={styles.loadMoreButton}
              onMouseDown={e => e.preventDefault()}
              onClick={() => load(page + 1, debouncedSearch, true)}
              disabled={status === 'loadingMore'}
            >
              {status === 'loadingMore' ? 'Memuat...' : 'Muat Lebih Banyak'}
            </button>
          )}
        </div>
      )}
    </div>
  )
})
