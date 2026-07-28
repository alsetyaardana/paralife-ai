import React, { useState } from 'react'
import { TrendingUp, TrendingDown, Clock, Wallet } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { financeSummary, type FinanceSummary } from '../../../api/finance'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { Button } from '../../../components/Button/Button'
import { formatIDR, currentMonth } from '../financeUtils'
import styles from './ReportsPage.module.css'

interface TrendMonth {
  month: string
  data: FinanceSummary | null
  failed: boolean
}

function lastSixMonths(base: string): string[] {
  const [year, month] = base.split('-').map(Number)
  const months: string[] = []
  for (let i = 0; i < 6; i++) {
    const d = new Date(year, month - 1 - i, 1)
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return months.reverse()
}

export function ReportsPage() {
  const [month, setMonth] = useState(currentMonth())

  const [summaryState, reloadSummary] = useApiData(
    (sig) => financeSummary.get(month, undefined, sig), [month]
  )

  const [trendState, reloadTrend] = useApiData(
    async () => {
      const months = lastSixMonths(currentMonth())
      const results = await Promise.allSettled(months.map((m) => financeSummary.get(m)))
      return results.map((r, i): TrendMonth => (
        r.status === 'fulfilled'
          ? { month: months[i], data: r.value, failed: false }
          : { month: months[i], data: null, failed: true }
      ))
    },
    []
  )

  const summary = summaryState.status === 'ok' ? summaryState.data : null
  const trend = trendState.status === 'ok' ? trendState.data : []

  return (
    <div className={styles.root}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>Laporan Keuangan</h2>
        <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
          <input
            type="month"
            className={styles.monthPicker}
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
          <Button variant="secondary" size="sm" onClick={() => { reloadSummary(); reloadTrend() }}>
            Refresh
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className={styles.cards}>
        <SummaryCard
          label="Pemasukan"
          icon={<TrendingUp size={20} />}
          value={summary?.total_income}
          loading={summaryState.status === 'loading'}
          color="income"
        />
        <SummaryCard
          label="Pengeluaran"
          icon={<TrendingDown size={20} />}
          value={summary?.total_expense}
          loading={summaryState.status === 'loading'}
          color="expense"
        />
        <SummaryCard
          label="Net"
          icon={<Wallet size={20} />}
          value={summary?.net}
          loading={summaryState.status === 'loading'}
          color={summary && summary.net >= 0 ? 'income' : 'expense'}
        />
        <SummaryCard
          label="Outstanding Reimburse"
          icon={<Clock size={20} />}
          value={summary?.outstanding_receivables}
          loading={summaryState.status === 'loading'}
          color="warning"
        />
      </div>

      {summaryState.status === 'error' && (
        <ErrorState message={summaryState.message} onRetry={reloadSummary} />
      )}

      {/* Pengeluaran per Kategori */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionSubTitle}>Pengeluaran per Kategori</h3>
        </div>
        {summaryState.status === 'loading' && <p>Memuat...</p>}
        {summaryState.status === 'error' && (
          <ErrorState message={summaryState.message} onRetry={reloadSummary} />
        )}
        {summaryState.status === 'ok' && (() => {
          const expenseByCategory = summary!.by_category.filter((c) => c.direction === 'expense')
          if (expenseByCategory.length === 0) {
            return (
              <EmptyState
                title="Belum ada pengeluaran"
                description="Belum ada transaksi pengeluaran pada bulan ini."
              />
            )
          }
          return (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Kategori</th>
                  <th className={styles.right}>Total</th>
                </tr>
              </thead>
              <tbody>
                {expenseByCategory.map((c) => (
                  <tr key={`${c.category_id ?? 'none'}-${c.direction}`}>
                    <td>{c.category_name || 'Tanpa Kategori'}</td>
                    <td className={[styles.right, styles.expense].join(' ')}>{formatIDR(c.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        })()}
      </div>

      {/* Tren Bulanan */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionSubTitle}>Tren Bulanan</h3>
        </div>
        {trendState.status === 'loading' && <p>Memuat...</p>}
        {trendState.status === 'error' && (
          <ErrorState message={trendState.message} onRetry={reloadTrend} />
        )}
        {trendState.status === 'ok' && trend.length > 0 && (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Bulan</th>
                <th className={styles.right}>Pemasukan</th>
                <th className={styles.right}>Pengeluaran</th>
                <th className={styles.right}>Net</th>
              </tr>
            </thead>
            <tbody>
              {trend.map((row) => (
                <tr key={row.month}>
                  <td>{row.month}</td>
                  {row.failed || !row.data ? (
                    <td colSpan={3} className={styles.rowError}>Gagal memuat data bulan ini</td>
                  ) : (
                    <>
                      <td className={[styles.right, styles.income].join(' ')}>{formatIDR(row.data.total_income)}</td>
                      <td className={[styles.right, styles.expense].join(' ')}>{formatIDR(row.data.total_expense)}</td>
                      <td className={styles.right}>{formatIDR(row.data.net)}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

function SummaryCard({
  label, icon, value, loading, color,
}: {
  label: string
  icon: React.ReactNode
  value: number | undefined
  loading: boolean
  color: 'income' | 'expense' | 'warning'
}) {
  return (
    <div className={[styles.card, styles[`card_${color}`]].join(' ')}>
      <div className={styles.cardIcon}>{icon}</div>
      <div className={styles.cardLabel}>{label}</div>
      <div className={styles.cardValue}>
        {loading ? <span className={styles.valueSkeleton} /> : formatIDR(value ?? 0)}
      </div>
    </div>
  )
}
