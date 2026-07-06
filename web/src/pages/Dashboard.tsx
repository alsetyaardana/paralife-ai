import { useState } from 'react'
import { Calendar, CheckCircle2, AlertTriangle, Clock, Wallet, ExternalLink, RotateCcw, Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageTitle } from '../shell/ShellTitleContext'
import { useApiData } from '../hooks/useApiData'
import { commandDayApi } from '../api/command'
import type { TimeboxItem } from '../api/command'
import { apiGet } from '../api/client'
import { projectsApi } from '../api/workspace'
import type { Task, Activity } from '../api/workspace'
import { Skeleton } from '../components/Skeleton/Skeleton'
import { ErrorState } from '../components/ErrorState/ErrorState'
import { Badge } from '../components/Badge/Badge'
import { Drawer } from '../components/Drawer/Drawer'
import { useToast } from '../components/Toast/Toast'
import { ModuleContext } from './workspace/ModuleContext'
import { TaskForm } from './workspace/tasks/TaskForm'
import { ActivityForm } from './workspace/activities/ActivityForm'
import { fmtDate, today } from './domainUtils'
import styles from './Dashboard.module.css'

// ── Finance summary ───────────────────────────────────────────────────────────

interface FinanceSummary {
  income_total: string
  expense_total: string
  balance: string
  account_count: number
  transaction_count: number
}

function currentMonth(): string {
  return new Date().toISOString().slice(0, 7)
}

function fmtRupiah(val: string | number | undefined): string {
  if (val === undefined || val === null) return '—'
  const n = typeof val === 'string' ? parseFloat(val) : val
  if (isNaN(n)) return '—'
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
}

function fmtTime(t: string | null | undefined): string {
  if (!t) return ''
  // t might be "HH:MM:SS" or "HH:MM"
  return t.slice(0, 5)
}

// ── Edit drawer (reuses existing TaskForm/ActivityForm) ────────────────────────

interface DashboardEditDrawerProps {
  item: TimeboxItem | null
  onClose: () => void
  onSaved: () => void
}

function DashboardEditDrawer({ item, onClose, onSaved }: DashboardEditDrawerProps) {
  const isTask = item?.entity_type === 'task'
  const module = (item?.module === 'ardspace' ? 'ardspace' : 'workspace') as 'workspace' | 'ardspace'

  const [projectsState] = useApiData(
    (sig) => (isTask ? projectsApi.list({ module }, sig) : Promise.resolve({ projects: [] })),
    [isTask, module],
  )
  const projects = projectsState.status === 'ok' ? projectsState.data.projects : []

  return (
    <Drawer open={!!item} title={isTask ? 'Edit Task' : 'Edit Aktivitas'} onClose={onClose}>
      {item && (
        <ModuleContext.Provider value={module}>
          {isTask ? (
            <TaskForm
              projects={projects}
              initial={item as unknown as Task}
              onSuccess={onSaved}
              onCancel={onClose}
            />
          ) : (
            <ActivityForm
              initial={item as unknown as Activity}
              onSuccess={onSaved}
              onCancel={onClose}
            />
          )}
        </ModuleContext.Provider>
      )}
    </Drawer>
  )
}

// ── Dashboard ─────────────────────────────────────────────────────────────────

export function Dashboard() {
  const todayStr = today()
  const { showToast } = useToast()
  const [cmdState, cmdReload] = useApiData((sig) => commandDayApi.get(undefined, sig), [])
  const month = currentMonth()
  const [finState, finReload] = useApiData(
    (sig) => apiGet<FinanceSummary>(`/api/ardfinance/summary/?month=${month}`, sig),
    [month],
  )
  const [showAllOverdue, setShowAllOverdue] = useState(false)
  const [showAllSchedule, setShowAllSchedule] = useState(false)
  const [editingItem, setEditingItem] = useState<TimeboxItem | null>(null)

  function handleSaved() {
    setEditingItem(null)
    cmdReload()
    showToast('Perubahan berhasil disimpan', 'success')
  }

  return (
    <>
      <PageTitle title="Dashboard" />
      <div className={styles.root}>

        {/* ── Header row ─────────────────────────────────────────────────── */}
        <div className={styles.header}>
          <div>
            <h1 className={styles.pageTitle}>Dashboard</h1>
            <p className={styles.pageDate}>
              {fmtDate(todayStr)}
            </p>
          </div>
        </div>

        {/* ── Main grid ──────────────────────────────────────────────────── */}
        <div className={styles.grid}>

          {/* Today card */}
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <Calendar size={16} className={styles.cardIcon} />
              <span className={styles.cardTitle}>Hari Ini</span>
            </div>
            {cmdState.status === 'loading' && (
              <div className={styles.skeletonStack}>
                <Skeleton height={28} width="60%" />
                <Skeleton height={18} width="40%" />
                <Skeleton height={18} width="40%" />
              </div>
            )}
            {cmdState.status === 'error' && (
              <ErrorState message={cmdState.message} onRetry={cmdReload} />
            )}
            {cmdState.status === 'ok' && (
              <div className={styles.statGroup}>
                <div className={styles.statRow}>
                  <Clock size={14} className={styles.statIcon} />
                  <span className={styles.statLabel}>Terjadwal</span>
                  <span className={styles.statValue}>{cmdState.data.timeboxes.length}</span>
                </div>
                <div className={styles.statRow}>
                  <AlertTriangle size={14} className={`${styles.statIcon} ${styles.danger}`} />
                  <span className={styles.statLabel}>Overdue</span>
                  <span className={`${styles.statValue} ${cmdState.data.overdue.length > 0 ? styles.danger : ''}`}>
                    {cmdState.data.overdue.length}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Routines card */}
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <CheckCircle2 size={16} className={styles.cardIcon} />
              <span className={styles.cardTitle}>Rutinitas Aktif</span>
            </div>
            {cmdState.status === 'loading' && (
              <div className={styles.skeletonStack}>
                <Skeleton height={28} width="50%" />
                <Skeleton height={18} width="70%" />
              </div>
            )}
            {cmdState.status === 'error' && (
              <ErrorState message={cmdState.message} onRetry={cmdReload} />
            )}
            {cmdState.status === 'ok' && (() => {
              const active = cmdState.data.routines
              const done = cmdState.data.routine_logs.filter(
                (l) => l.done_date === todayStr,
              )
              const total = active.length
              const doneCount = done.length
              return (
                <div className={styles.statGroup}>
                  <div className={styles.routineProgress}>
                    <span className={styles.routineCount}>
                      <strong>{doneCount}</strong>
                      <span className={styles.routineTotal}> / {total}</span>
                    </span>
                    <span className={styles.routineLabel}>selesai hari ini</span>
                  </div>
                  {total > 0 && (
                    <div className={styles.progressBar}>
                      <div
                        className={styles.progressFill}
                        style={{ width: `${Math.round((doneCount / total) * 100)}%` }}
                      />
                    </div>
                  )}
                  {total === 0 && (
                    <p className={styles.emptyNote}>Tidak ada rutinitas aktif</p>
                  )}
                </div>
              )
            })()}
          </div>

          {/* Finance mini widget */}
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <Wallet size={16} className={styles.cardIcon} />
              <span className={styles.cardTitle}>Keuangan</span>
              <span className={styles.cardSub}>{month}</span>
            </div>
            {finState.status === 'loading' && (
              <div className={styles.skeletonStack}>
                <Skeleton height={28} width="70%" />
                <Skeleton height={18} width="50%" />
              </div>
            )}
            {finState.status === 'error' && (
              <div className={styles.widgetError}>
                <AlertTriangle size={14} />
                <span>Data keuangan tidak tersedia</span>
                <button className={styles.retryBtn} onClick={finReload}>
                  <RotateCcw size={12} /> Coba lagi
                </button>
              </div>
            )}
            {finState.status === 'ok' && (
              <div className={styles.statGroup}>
                <div className={styles.statRow}>
                  <span className={styles.statLabel}>Pengeluaran</span>
                  <span className={`${styles.statValue} ${styles.danger}`}>
                    {fmtRupiah(finState.data.expense_total)}
                  </span>
                </div>
                <div className={styles.statRow}>
                  <span className={styles.statLabel}>Pemasukan</span>
                  <span className={`${styles.statValue} ${styles.success}`}>
                    {fmtRupiah(finState.data.income_total)}
                  </span>
                </div>
                <div className={styles.statRow}>
                  <span className={styles.statLabel}>Transaksi</span>
                  <span className={styles.statValue}>{finState.data.transaction_count}</span>
                </div>
                <Link to="/app/finance" className={styles.cardLink}>
                  Lihat detail <ExternalLink size={12} />
                </Link>
              </div>
            )}
          </div>

        </div>

        {/* ── Overdue items ───────────────────────────────────────────────── */}
        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <AlertTriangle size={15} className={styles.danger} />
            <h2 className={styles.sectionTitle}>Item Overdue</h2>
          </div>
          {cmdState.status === 'loading' && (
            <div className={styles.listCard}>
              {[1, 2, 3].map((i) => (
                <div key={i} className={styles.listRow}>
                  <Skeleton height={16} width="55%" />
                  <Skeleton height={16} width="15%" />
                </div>
              ))}
            </div>
          )}
          {cmdState.status === 'error' && (
            <ErrorState message={cmdState.message} onRetry={cmdReload} />
          )}
          {cmdState.status === 'ok' && (() => {
            const all = cmdState.data.overdue
            const items = showAllOverdue ? all : all.slice(0, 5)
            if (items.length === 0) {
              return <p className={styles.emptyNote}>Tidak ada item overdue. 🎉</p>
            }
            return (
              <div className={styles.listCard}>
                {items.map((item, i) => {
                  const isTask = item.entity_type === 'task'
                  return (
                    <div key={i} className={styles.listRow}>
                      <span className={styles.itemTitle}>
                        {item.title ?? '(tanpa judul)'}
                      </span>
                      <Badge color={isTask ? 'workspace' : 'ardspace'}>
                        {isTask ? 'Task' : 'Activity'}
                      </Badge>
                      <button
                        type="button"
                        className={styles.editBtn}
                        aria-label={`Edit ${item.title ?? ''}`}
                        onClick={() => setEditingItem(item)}
                      >
                        <Pencil size={13} />
                      </button>
                    </div>
                  )
                })}
                {all.length > 5 && (
                  <button
                    type="button"
                    className={styles.moreBtn}
                    onClick={() => setShowAllOverdue(v => !v)}
                  >
                    {showAllOverdue ? 'Tampilkan lebih sedikit' : `+${all.length - 5} lainnya`}
                  </button>
                )}
              </div>
            )
          })()}
        </div>

        {/* ── Today's schedule ────────────────────────────────────────────── */}
        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <Clock size={15} />
            <h2 className={styles.sectionTitle}>Jadwal Hari Ini</h2>
          </div>
          {cmdState.status === 'loading' && (
            <div className={styles.listCard}>
              {[1, 2, 3].map((i) => (
                <div key={i} className={styles.listRow}>
                  <Skeleton height={16} width="50%" />
                  <Skeleton height={16} width="20%" />
                  <Skeleton height={16} width="20%" />
                </div>
              ))}
            </div>
          )}
          {cmdState.status === 'error' && (
            <ErrorState message={cmdState.message} onRetry={cmdReload} />
          )}
          {cmdState.status === 'ok' && (() => {
            const all = cmdState.data.timeboxes
            const items = showAllSchedule ? all : all.slice(0, 5)
            if (items.length === 0) {
              return <p className={styles.emptyNote}>Tidak ada jadwal untuk hari ini.</p>
            }
            return (
              <div className={styles.listCard}>
                {items.map((item, i) => {
                  const isTask = item.entity_type === 'task'
                  const start = fmtTime(item.timebox_start)
                  const end = fmtTime(item.timebox_end)
                  const timeRange = start ? (end ? `${start} – ${end}` : start) : ''
                  return (
                    <div key={i} className={styles.scheduleRow}>
                      <span className={styles.itemTitle}>
                        {item.title ?? '(tanpa judul)'}
                      </span>
                      <Badge color={isTask ? 'workspace' : 'ardspace'}>
                        {isTask ? 'Task' : 'Activity'}
                      </Badge>
                      {timeRange && (
                        <span className={styles.timeRange}>{timeRange}</span>
                      )}
                      <button
                        type="button"
                        className={styles.editBtn}
                        aria-label={`Edit ${item.title ?? ''}`}
                        onClick={() => setEditingItem(item)}
                      >
                        <Pencil size={13} />
                      </button>
                    </div>
                  )
                })}
                {all.length > 5 && (
                  <button
                    type="button"
                    className={styles.moreBtn}
                    onClick={() => setShowAllSchedule(v => !v)}
                  >
                    {showAllSchedule ? 'Tampilkan lebih sedikit' : `+${all.length - 5} lainnya`}
                  </button>
                )}
              </div>
            )
          })()}
        </div>

      </div>

      <DashboardEditDrawer
        item={editingItem}
        onClose={() => setEditingItem(null)}
        onSaved={handleSaved}
      />
    </>
  )
}
