import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useApiData } from '../../../hooks/useApiData'
import { tasksApi, activitiesApi } from '../../../api/workspace'
import type { Task, Activity } from '../../../api/workspace'
import { Button } from '../../../components/Button/Button'
import { Badge } from '../../../components/Badge/Badge'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { TaskStatusBadge, QUADRANT_HELPER } from '../../domainUtils'
import { useModule, moduleBasePath } from '../ModuleContext'
import { dateRangeForScope, type DateScope } from '../../dateUtils'
import styles from '../workspace.module.css'

type MatrixItem =
  | { kind: 'task'; data: Task }
  | { kind: 'activity'; data: Activity }

const QUADRANTS = [
  { key: 'Q1', label: 'Q1 — Kerjakan Sekarang', color: 'var(--color-danger)' },
  { key: 'Q2', label: 'Q2 — Jadwalkan', color: 'var(--color-primary)' },
  { key: 'Q3', label: 'Q3 — Delegasikan & Monitor', color: 'var(--color-warning)' },
  { key: 'Q4', label: 'Q4 — Kurangi / Abaikan', color: 'var(--color-text-muted)' },
]

// 'all' is intentionally excluded from the visible options — Eisenhower defaults to
// today's items only. The DateScope type/filter logic still supports 'all' internally
// (matchesDateScope) in case it's needed again later.
const DATE_SCOPE_OPTIONS: { value: DateScope; label: string }[] = [
  { value: 'today', label: 'Hari Ini' },
  { value: 'week', label: 'Minggu Ini' },
  { value: 'month', label: 'Bulan Ini' },
]
const VISIBLE_SCOPES = new Set(DATE_SCOPE_OPTIONS.map(o => o.value))

function parseScope(value: string | null): DateScope {
  return value && VISIBLE_SCOPES.has(value as DateScope) ? (value as DateScope) : 'today'
}

function matchesDateScope(timebox_date: string | null | undefined, scope: DateScope): boolean {
  if (scope === 'all') return true
  if (!timebox_date) return false
  const { from, to } = dateRangeForScope(scope)
  return timebox_date >= from && timebox_date <= to
}

export function MatrixPage() {
  const navigate = useNavigate()
  const module = useModule()
  const base = moduleBasePath(module)

  const [searchParams, setSearchParams] = useSearchParams()
  const dateScope = parseScope(searchParams.get('scope'))
  const activeOnly = searchParams.get('active') !== 'false'

  function setDateScope(scope: DateScope) {
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      params.set('scope', scope)
      return params
    }, { replace: true })
  }

  function setActiveOnly(value: boolean | ((prev: boolean) => boolean)) {
    const next = typeof value === 'function' ? value(activeOnly) : value
    setSearchParams(prev => {
      const params = new URLSearchParams(prev)
      params.set('active', String(next))
      return params
    }, { replace: true })
  }

  const [rev] = useState(0)

  const [tasksState, reloadTasks] = useApiData(
    (sig) => tasksApi.list({ module }, sig),
    [rev, module],
  )
  const [activitiesState, reloadActivities] = useApiData(
    (sig) => activitiesApi.list({ module }, sig),
    [rev, module],
  )

  const tasks = tasksState.status === 'ok' ? tasksState.data.tasks : []
  const activities = activitiesState.status === 'ok' ? activitiesState.data.activities : []

  const loading = tasksState.status === 'loading' || activitiesState.status === 'loading'
  const error = tasksState.status === 'error' || activitiesState.status === 'error'

  function reload() {
    reloadTasks()
    reloadActivities()
  }

  function itemsForQuadrant(q: string): MatrixItem[] {
    const taskItems: MatrixItem[] = tasks
      .filter(t =>
        t.quadrant === q &&
        (!activeOnly || (t.status !== 'done' && t.status !== 'archived')) &&
        matchesDateScope(t.timebox_date, dateScope)
      )
      .map(t => ({ kind: 'task', data: t }))
    const activityItems: MatrixItem[] = activities
      .filter(a =>
        a.quadrant === q &&
        (!activeOnly || (a.status !== 'done' && a.status !== 'archived')) &&
        matchesDateScope(a.timebox_date, dateScope)
      )
      .map(a => ({ kind: 'activity', data: a }))
    return [...taskItems, ...activityItems]
  }

  function handleItemClick(item: MatrixItem) {
    if (item.kind === 'task') {
      navigate(`${base}/tasks/${item.data.id}`)
    } else {
      navigate(`${base}/activities/${item.data.id}`)
    }
  }

  if (error) {
    const msg = tasksState.status === 'error' ? tasksState.message : (activitiesState.status === 'error' ? activitiesState.message : 'Error')
    return <ErrorState message={msg} onRetry={reload} />
  }

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Eisenhower Matrix</h2>
          <p className={styles.pageSubtitle}>Task dan aktivitas berdasarkan kuadran prioritas</p>
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
          {DATE_SCOPE_OPTIONS.map(opt => (
            <Button
              key={opt.value}
              variant={dateScope === opt.value ? 'primary' : 'secondary'}
              size="sm"
              onClick={() => setDateScope(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
          <Button
            variant={activeOnly ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setActiveOnly(v => !v)}
          >
            {activeOnly ? 'Tampilkan Semua' : 'Aktif Saja'}
          </Button>
        </div>
      </div>

      {loading && (
        <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={2} />)}</div>
      )}

      {!loading && (
        <div className={styles.matrixGrid}>
          {QUADRANTS.map(q => {
            const items = itemsForQuadrant(q.key)
            const helper = QUADRANT_HELPER[q.key]
            return (
              <div key={q.key} className={styles.matrixCell}>
                <div className={styles.matrixCellTitle} style={{ color: q.color }}>
                  {q.label}
                  <span style={{ marginLeft: 8, fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', fontWeight: 'normal' }}>
                    ({items.length})
                  </span>
                </div>
                {helper && (
                  <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', margin: '2px 0 8px', fontStyle: 'italic' }}>
                    {helper}
                  </p>
                )}
                {items.length === 0 ? (
                  <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', margin: '8px 0' }}>
                    Tidak ada item
                  </p>
                ) : (
                  <div>
                    {items.map((item) => (
                      <div
                        key={`${item.kind}-${item.data.id}`}
                        className={styles.matrixItem}
                        onClick={() => handleItemClick(item)}
                      >
                        <Badge color={item.kind === 'task' ? 'info' : 'warning'}>
                          {item.kind === 'task' ? 'Task' : 'Aktivitas'}
                        </Badge>
                        <span className={styles.matrixItemTitle}>{item.data.title}</span>
                        <TaskStatusBadge status={item.data.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
