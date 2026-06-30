import React from 'react'
import { useNavigate } from 'react-router-dom'
import { TrendingUp, TrendingDown, Clock, Wallet } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { financeAccounts, financeSummary, financeTransactions } from '../../../api/finance'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { Button } from '../../../components/Button/Button'
import { formatIDR, formatDate, currentMonth, StatusBadge, DirectionBadge, TransferAccountRoute } from '../financeUtils'
import styles from './FinanceOverview.module.css'

export function FinanceOverview() {
  const navigate = useNavigate()
  const month = currentMonth()

  const [accountsState, reloadAccounts] = useApiData(
    (sig) => financeAccounts.list(sig), []
  )
  const [summaryState, reloadSummary] = useApiData(
    (sig) => financeSummary.get(month, undefined, sig), [month]
  )
  const [recentState] = useApiData(
    (sig) => financeTransactions.list({ page: 1, page_size: 5 }, sig), []
  )

  const accounts = accountsState.status === 'ok' ? accountsState.data : []
  const summary = summaryState.status === 'ok' ? summaryState.data : null
  const recent = recentState.status === 'ok' ? recentState.data.items : []

  return (
    <div className={styles.root}>
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>Ringkasan {month}</h2>
        <Button variant="secondary" size="sm" onClick={() => { reloadAccounts(); reloadSummary() }}>
          Refresh
        </Button>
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

      {/* Accounts */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionSubTitle}>Akun</h3>
          <Button variant="ghost" size="sm" onClick={() => navigate('/app/finance/accounts')}>
            Lihat semua →
          </Button>
        </div>
        {accountsState.status === 'loading' && (
          <div>{[0,1,2].map(i => <SkeletonRow key={i} cols={3} />)}</div>
        )}
        {accountsState.status === 'error' && (
          <ErrorState message={accountsState.message} onRetry={reloadAccounts} />
        )}
        {accountsState.status === 'ok' && accounts.length === 0 && (
          <EmptyState
            title="Belum ada akun"
            description="Tambah akun keuangan pertama."
            action={<Button variant="primary" size="sm" onClick={() => navigate('/app/finance/accounts')}>+ Akun Baru</Button>}
          />
        )}
        {accountsState.status === 'ok' && accounts.length > 0 && (
          <div className={styles.accountGrid}>
            {accounts.filter(a => a.is_active).slice(0, 6).map(acc => (
              <button
                key={acc.id}
                className={styles.accountCard}
                style={{ borderLeftColor: acc.color }}
                onClick={() => navigate(`/app/finance/accounts/${acc.id}`)}
              >
                <span className={styles.accountName}>{acc.name}</span>
                <span className={styles.accountType}>{acc.account_type}</span>
                <span className={styles.accountBalance}>{formatIDR(acc.balance)}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Recent transactions */}
      <div className={styles.section}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionSubTitle}>Transaksi Terbaru</h3>
          <Button variant="ghost" size="sm" onClick={() => navigate('/app/finance/transactions')}>
            Lihat semua →
          </Button>
        </div>
        {recentState.status === 'loading' && (
          <div>{[0,1,2,3,4].map(i => <SkeletonRow key={i} cols={5} />)}</div>
        )}
        {recentState.status === 'error' && (
          <p className={styles.errorText}>Gagal memuat transaksi terbaru.</p>
        )}
        {recentState.status === 'ok' && recent.length === 0 && (
          <EmptyState
            title="Belum ada transaksi"
            description="Tambah transaksi atau impor data keuangan."
          />
        )}
        {recentState.status === 'ok' && recent.length > 0 && (
          <table className={styles.recentTable}>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Deskripsi</th>
                <th>Akun</th>
                <th>Status</th>
                <th className={styles.right}>Jumlah</th>
              </tr>
            </thead>
            <tbody>
              {recent.map(tx => (
                <tr
                  key={tx.id}
                  className={styles.recentRow}
                  onClick={() => navigate(`/app/finance/transactions/${tx.id}`)}
                >
                  <td className={styles.dateCell}>{formatDate(tx.transaction_date)}</td>
                  <td>
                    <div className={styles.descCell}>
                      <DirectionBadge dir={tx.direction} purpose={tx.purpose} />
                      <span>{tx.description || '—'}</span>
                    </div>
                  </td>
                  <td>
                    {tx.purpose === 'transfer'
                      ? <TransferAccountRoute accountName={tx.account_name} linkedTransaction={tx.linked_transaction} direction={tx.direction} />
                      : tx.account_name}
                  </td>
                  <td><StatusBadge status={tx.status} /></td>
                  <td className={[styles.right, tx.direction === 'income' ? styles.income : styles.expense].join(' ')}>
                    {tx.direction === 'income' ? '+' : '-'}{formatIDR(tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Outstanding reimbursements shortcut */}
      {summary && summary.outstanding_receivables > 0 && (
        <div className={styles.reimburseBanner}>
          <span>
            Ada <strong>{formatIDR(summary.outstanding_receivables)}</strong> reimbursement outstanding.
          </span>
          <Button variant="secondary" size="sm" onClick={() => navigate('/app/finance/reimbursements')}>
            Lihat →
          </Button>
        </div>
      )}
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

