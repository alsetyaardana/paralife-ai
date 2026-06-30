import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useApiData } from '../../../hooks/useApiData'
import { tasksApi, activitiesApi } from '../../../api/workspace'
import type { Task, Activity } from '../../../api/workspace'
import { Button } from '../../../components/Button/Button'
import { Badge } from '../../../components/Badge/Badge'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { TaskStatusBadge, ACTIVITY_TYPE_LABELS } from '../../domainUtils'
import { useModule, moduleBasePath } from '../ModuleContext'
import styles from '../workspace.module.css'

type MatrixItem =
  | { kind: 'task'; data: Task }
  | { kind: 'activity'; data: Activity }

const QUADRANTS = [
  { key: 'Q1', label: 'Q1 — Mendesak & Penting', color: 'var(--color-danger)' },
  { key: 'Q2', label: 'Q2 — Tidak Mendesak & Penting', color: 'var(--color-primary)' },
  { key: 'Q3', label: 'Q3 — Mendesak & Tidak Penting', color: 'var(--color-warning)' },
  { key: 'Q4', label: 'Q4 — Tidak Mendesak & Tidak Penting', color: 'var(--color-text-muted)' },
]

export function MatrixPage() {
  const navigate = useNavigate()
  const module = useModule()
  const [activeOnly, setActiveOnly] = useState(true)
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
      .filter(t => t.quadrant === q && (!activeOnly || (t.status !== 'done' && t.status !== 'archived')))
      .map(t => ({ kind: 'task', data: t }))
    const activityItems: MatrixItem[] = activities
      .filter(a => a.quadrant === q && (!activeOnly || (a.status !== 'done' && a.status !== 'archived')))
      .map(a => ({ kind: 'activity', data: a }))
    return [...taskItems, ...activityItems]
  }

  function handleItemClick(item: MatrixItem) {
    const base = moduleBasePath(module)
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
        <Button
          variant={activeOnly ? 'primary' : 'secondary'}
          size="sm"
          onClick={() => setActiveOnly(v => !v)}
        >
          {activeOnly ? 'Tampilkan Semua' : 'Aktif Saja'}
        </Button>
      </div>

      {loading && (
        <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={2} />)}</div>
      )}

      {!loading && (
        <div className={styles.matrixGrid}>
          {QUADRANTS.map(q => {
            const items = itemsForQuadrant(q.key)
            return (
              <div key={q.key} className={styles.matrixCell}>
                <div className={styles.matrixCellTitle} style={{ color: q.color }}>
                  {q.label}
                  <span style={{ marginLeft: 8, fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', fontWeight: 'normal' }}>
                    ({items.length})
                  </span>
                </div>
                {items.length === 0 ? (
                  <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', margin: '8px 0' }}>
                    Tidak ada item
                  </p>
                ) : (
                  <div>
                    {items.map((item, idx) => (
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
