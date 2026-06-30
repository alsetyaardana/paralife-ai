import { Calendar, CheckCircle2, AlertTriangle, Clock, Wallet, ExternalLink, RotateCcw, Briefcase, User, DollarSign, MapPin, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PageTitle } from '../shell/ShellTitleContext'
import { useApiData } from '../hooks/useApiData'
import { commandDayApi } from '../api/command'
import { apiGet } from '../api/client'
import { Skeleton } from '../components/Skeleton/Skeleton'
import { ErrorState } from '../components/ErrorState/ErrorState'
import { Badge } from '../components/Badge/Badge'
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

// ── Quick links ───────────────────────────────────────────────────────────────

const QUICK_LINKS = [
  { label: 'Workspace', icon: Briefcase, to: '/app/workspace', color: 'workspace' as const },
  { label: 'Ardspace', icon: User, to: '/app/ardspace', color: 'ardspace' as const },
  { label: 'Finance', icon: DollarSign, to: '/app/finance', color: 'finance' as const },
  { label: 'Areas & Routines', icon: MapPin, to: '/app/areas-routines', color: 'default' as const },
  { label: 'Search', icon: Search, to: '/app/search', color: 'default' as const },
]

// ── Dashboard ─────────────────────────────────────────────────────────────────

export function Dashboard() {
  const todayStr = today()
  const [cmdState, cmdReload] = useApiData((sig) => commandDayApi.get(undefined, sig), [])
  const month = currentMonth()
  const [finState, finReload] = useApiData(
    (sig) => apiGet<FinanceSummary>(`/api/ardfinance/summary/?month=${month}`, sig),
    [month],
  )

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
            const items = cmdState.data.overdue.slice(0, 5)
            if (items.length === 0) {
              return <p className={styles.emptyNote}>Tidak ada item overdue. 🎉</p>
            }
            return (
              <div className={styles.listCard}>
                {items.map((item, i) => {
                  const isTask = item.entity_type === 'task'
                  const to = isTask ? '/app/workspace' : '/app/ardspace'
                  return (
                    <div key={i} className={styles.listRow}>
                      <Link to={to} className={styles.itemTitle}>
                        {item.title ?? item.name ?? '(tanpa judul)'}
                      </Link>
                      <Badge color={isTask ? 'workspace' : 'ardspace'}>
                        {isTask ? 'Task' : 'Activity'}
                      </Badge>
                    </div>
                  )
                })}
                {cmdState.data.overdue.length > 5 && (
                  <p className={styles.moreNote}>+{cmdState.data.overdue.length - 5} lainnya</p>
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
            const items = cmdState.data.timeboxes.slice(0, 5)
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
                        {item.title ?? item.name ?? '(tanpa judul)'}
                      </span>
                      <Badge color={isTask ? 'workspace' : 'ardspace'}>
                        {isTask ? 'Task' : 'Activity'}
                      </Badge>
                      {timeRange && (
                        <span className={styles.timeRange}>{timeRange}</span>
                      )}
                    </div>
                  )
                })}
                {cmdState.data.timeboxes.length > 5 && (
                  <p className={styles.moreNote}>+{cmdState.data.timeboxes.length - 5} lainnya</p>
                )}
              </div>
            )
          })()}
        </div>

        {/* ── Quick links ─────────────────────────────────────────────────── */}
        <div className={styles.section}>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionTitle}>Navigasi Cepat</h2>
          </div>
          <div className={styles.quickLinks}>
            {QUICK_LINKS.map(({ label, icon: Icon, to }) => (
              <Link key={to} to={to} className={styles.quickLink}>
                <Icon size={18} className={styles.quickLinkIcon} />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        </div>

      </div>
    </>
  )
}
