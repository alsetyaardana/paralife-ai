import { useState, useMemo, useCallback } from 'react'
import { ArrowDownCircle, ArrowUpCircle, ArrowLeftRight, Search, Trash2, Tag } from 'lucide-react'
import { PageTitle } from '../../shell/ShellTitleContext'
import { Tabs } from '../../components/Tabs/Tabs'
import { Badge } from '../../components/Badge/Badge'
import { Button } from '../../components/Button/Button'
import { Select } from '../../components/Select/Select'
import { Table } from '../../components/Table/Table'
import { EmptyState } from '../../components/EmptyState/EmptyState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import {
  queryTransactions,
  FIXTURE_ACCOUNTS,
  type FixtureTransaction,
  type TransactionFilters,
} from '../../fixtures/finance'
import styles from './FinanceTransactions.module.css'

const FINANCE_TABS = [
  { key: 'overview',        label: 'Overview' },
  { key: 'accounts',        label: 'Accounts' },
  { key: 'transactions',    label: 'Transactions' },
  { key: 'reimbursements',  label: 'Reimbursements' },
  { key: 'categories',      label: 'Categories' },
  { key: 'import',          label: 'Import' },
  { key: 'reports',         label: 'Reports' },
]

const PAGE_SIZE = 10

function formatIDR(amount: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount)
}

function directionBadge(dir: FixtureTransaction['direction']) {
  if (dir === 'INCOME')  return <Badge color="success">Pemasukan</Badge>
  if (dir === 'EXPENSE') return <Badge color="danger">Pengeluaran</Badge>
  return <Badge color="info">Transfer</Badge>
}

function statusBadge(status: FixtureTransaction['status']) {
  if (status === 'SETTLED')  return <Badge color="success">Settled</Badge>
  if (status === 'PENDING')  return <Badge color="warning">Pending</Badge>
  return <Badge color="default">Cancelled</Badge>
}

function DirectionIcon({ dir }: { dir: FixtureTransaction['direction'] }) {
  if (dir === 'INCOME')  return <ArrowUpCircle size={14} className={styles.iconIncome} />
  if (dir === 'EXPENSE') return <ArrowDownCircle size={14} className={styles.iconExpense} />
  return <ArrowLeftRight size={14} className={styles.iconTransfer} />
}

export function FinanceTransactions() {
  const [activeTab, setActiveTab] = useState('transactions')
  const [filters, setFilters] = useState<TransactionFilters>({
    search: '', account: '', direction: '', status: '', purpose: '',
  })
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [loading] = useState(false)

  const setFilter = useCallback(<K extends keyof TransactionFilters>(key: K, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setPage(1)
    setSelected(new Set())
  }, [])

  const result = useMemo(
    () => queryTransactions(filters, { field: 'date', dir: 'desc' }, page, PAGE_SIZE),
    [filters, page],
  )

  const totalPages = Math.max(1, Math.ceil(result.total / PAGE_SIZE))

  function handleSelectRow(id: number, sel: boolean) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (sel) { next.add(id) } else { next.delete(id) }
      return next
    })
  }

  function handleSelectAll(sel: boolean) {
    setSelected(sel ? new Set(result.items.map((r) => r.id)) : new Set())
  }

  function clearFilters() {
    setFilters({ search: '', account: '', direction: '', status: '', purpose: '' })
    setPage(1)
  }

  const hasFilters = Object.values(filters).some(Boolean)

  const columns = [
    {
      key: 'date',
      header: 'Tanggal',
      width: '110px',
      render: (row: FixtureTransaction) => (
        <span className={styles.dateCell}>
          <DirectionIcon dir={row.direction} />
          {row.date}
        </span>
      ),
    },
    {
      key: 'description',
      header: 'Deskripsi',
      render: (row: FixtureTransaction) => (
        <div>
          <p className={styles.descPrimary}>{row.description}</p>
          {row.note && <p className={styles.descNote}>{row.note}</p>}
        </div>
      ),
    },
    {
      key: 'account',
      header: 'Akun',
      width: '140px',
      render: (row: FixtureTransaction) => (
        <span className={styles.cell}>{row.account}</span>
      ),
    },
    {
      key: 'category',
      header: 'Kategori',
      width: '150px',
      render: (row: FixtureTransaction) => (
        <span className={styles.categoryChip}>{row.category}</span>
      ),
    },
    {
      key: 'direction',
      header: 'Jenis',
      width: '110px',
      render: (row: FixtureTransaction) => directionBadge(row.direction),
    },
    {
      key: 'status',
      header: 'Status',
      width: '100px',
      render: (row: FixtureTransaction) => statusBadge(row.status),
    },
    {
      key: 'amount',
      header: 'Jumlah',
      width: '140px',
      align: 'right' as const,
      render: (row: FixtureTransaction) => (
        <span className={[
          styles.amount,
          row.direction === 'INCOME'  ? styles.amountIncome  : '',
          row.direction === 'EXPENSE' ? styles.amountExpense : '',
        ].join(' ')}>
          {formatIDR(row.amount)}
        </span>
      ),
    },
  ]

  return (
    <>
      <PageTitle title="Finance" subtitle="Transactions" />

      <div className={styles.root}>
        <Tabs tabs={FINANCE_TABS} active={activeTab} onChange={setActiveTab} />

        {activeTab !== 'transactions' ? (
          <div className={styles.tabPlaceholder}>
            <p className={styles.tabPlaceholderText}>
              Halaman <strong>{activeTab}</strong> belum dimigrasi ke klien React.
            </p>
          </div>
        ) : (
          <div className={styles.transactionsPane}>
            <div className={styles.fixtureNotice}>
              Data fixture — Finance backend direncanakan pada M16/M17
            </div>

            <div className={styles.pageHeader}>
              <div>
                <h2 className={styles.pageTitle}>Transaksi</h2>
                <p className={styles.pageSubtitle}>{result.total} transaksi ditemukan</p>
              </div>
              <div className={styles.headerActions}>
                <Button variant="primary" size="sm">+ Tambah Transaksi</Button>
              </div>
            </div>

            <div className={styles.filterBar}>
              <div className={styles.searchWrap}>
                <Search size={14} className={styles.searchIcon} />
                <input
                  className={styles.searchInput}
                  placeholder="Cari transaksi…"
                  value={filters.search}
                  onChange={(e) => setFilter('search', e.target.value)}
                />
              </div>

              <Select
                options={[
                  { value: '', label: 'Semua akun' },
                  ...FIXTURE_ACCOUNTS.map((a) => ({ value: a, label: a })),
                ]}
                value={filters.account}
                onChange={(e) => setFilter('account', e.target.value)}
              />

              <Select
                options={[
                  { value: '', label: 'Semua jenis' },
                  { value: 'INCOME',   label: 'Pemasukan' },
                  { value: 'EXPENSE',  label: 'Pengeluaran' },
                  { value: 'TRANSFER', label: 'Transfer' },
                ]}
                value={filters.direction}
                onChange={(e) => setFilter('direction', e.target.value)}
              />

              <Select
                options={[
                  { value: '', label: 'Semua status' },
                  { value: 'SETTLED',   label: 'Settled' },
                  { value: 'PENDING',   label: 'Pending' },
                  { value: 'CANCELLED', label: 'Cancelled' },
                ]}
                value={filters.status}
                onChange={(e) => setFilter('status', e.target.value)}
              />

              {hasFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Hapus filter
                </Button>
              )}
            </div>

            {selected.size > 0 && (
              <div className={styles.bulkBar}>
                <span className={styles.bulkCount}>{selected.size} dipilih</span>
                <Button variant="secondary" size="sm">
                  <Tag size={14} /> Kategorikan
                </Button>
                <Button variant="danger" size="sm">
                  <Trash2 size={14} /> Hapus
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                  Batal
                </Button>
              </div>
            )}

            {loading ? (
              <div>
                {Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} cols={6} />)}
              </div>
            ) : (
              <div className={styles.tableWrap}>
                <Table
                  columns={columns}
                  rows={result.items}
                  rowKey={(r) => r.id}
                  selectedKeys={selected as unknown as Set<string | number>}
                  onSelectRow={(k, s) => handleSelectRow(k as number, s)}
                  onSelectAll={handleSelectAll}
                  emptyState={
                    hasFilters ? (
                      <EmptyState
                        title="Tidak ada transaksi yang cocok"
                        description="Coba ubah atau hapus filter pencarian."
                        action={
                          <Button variant="secondary" size="sm" onClick={clearFilters}>
                            Hapus filter
                          </Button>
                        }
                      />
                    ) : (
                      <EmptyState
                        title="Belum ada transaksi"
                        description="Tambah transaksi pertama atau impor data keuangan."
                      />
                    )
                  }
                />
              </div>
            )}

            {result.total > 0 && (
              <div className={styles.pagination}>
                <span className={styles.paginationInfo}>
                  {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, result.total)} dari {result.total}
                </span>
                <div className={styles.paginationBtns}>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    ← Sebelumnya
                  </Button>
                  <span className={styles.pageIndicator}>Hal {page} / {totalPages}</span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Berikutnya →
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
