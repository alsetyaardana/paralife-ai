import { useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Plus } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { financeAccounts, financeCategories, financeTransactions } from '../../../api/finance'
import type { TransactionFilters, Direction, TxStatus, Purpose } from '../../../api/finance'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { Drawer } from '../../../components/Drawer/Drawer'
import { useToast } from '../../../components/Toast/Toast'
import {
  formatIDR, formatDate, DirectionBadge, StatusBadge, PurposeBadge, TransferAccountRoute,
  DIRECTION_OPTIONS, STATUS_OPTIONS, PURPOSE_OPTIONS,
} from '../financeUtils'
import { TransactionForm } from './TransactionForm'
import styles from './TransactionList.module.css'

const PAGE_SIZE = 20

export function TransactionList() {
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [filters, setFilters] = useState<TransactionFilters>({ page: 1, page_size: PAGE_SIZE })
  const [search, setSearch] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [rev, setRev] = useState(0)

  const [accountsState] = useApiData((sig) => financeAccounts.list(sig), [])
  const [catsState] = useApiData((sig) => financeCategories.list(undefined, sig), [])
  const [txState, reload] = useApiData(
    (sig) => financeTransactions.list(filters, sig),
    [filters, rev],
  )

  // Search debounce — not a filter param, done client-side by description match
  // Backend doesn't have a search field, so we filter locally on current page items
  const accounts = accountsState.status === 'ok' ? accountsState.data : []
  const categories = catsState.status === 'ok' ? catsState.data : []
  const txData = txState.status === 'ok' ? txState.data : null

  const setFilter = useCallback(<K extends keyof TransactionFilters>(
    key: K, value: TransactionFilters[K]
  ) => {
    setFilters(prev => ({ ...prev, [key]: value, ...(key !== 'page' && { page: 1 }) }))
  }, [])

  function clearFilters() {
    setFilters({ page: 1, page_size: PAGE_SIZE })
    setSearch('')
  }

  const hasFilters = !!(
    filters.account_id || filters.direction || filters.purpose ||
    filters.status || filters.category_id || filters.date_from || filters.date_to || search
  )

  const displayItems = search && txData
    ? txData.items.filter(t =>
        t.description.toLowerCase().includes(search.toLowerCase()) ||
        t.account_name.toLowerCase().includes(search.toLowerCase()) ||
        (t.category_name ?? '').toLowerCase().includes(search.toLowerCase())
      )
    : (txData?.items ?? [])

  const columns = [
    {
      key: 'date',
      header: 'Tanggal',
      width: '120px',
      render: (row: typeof displayItems[0]) => (
        <span className={styles.dateCell}>{formatDate(row.transaction_date)}</span>
      ),
    },
    {
      key: 'description',
      header: 'Deskripsi',
      render: (row: typeof displayItems[0]) => (
        <div>
          <p className={styles.descPrimary}>{row.description || '—'}</p>
          {row.category_name && <p className={styles.descNote}>{row.category_name}</p>}
        </div>
      ),
    },
    {
      key: 'account',
      header: 'Akun',
      width: '150px',
      render: (row: typeof displayItems[0]) => (
        row.purpose === 'transfer'
          ? <TransferAccountRoute accountName={row.account_name} linkedTransaction={row.linked_transaction} direction={row.direction} />
          : <span>{row.account_name}</span>
      ),
    },
    {
      key: 'direction',
      header: 'Jenis',
      width: '110px',
      render: (row: typeof displayItems[0]) => <DirectionBadge dir={row.direction} purpose={row.purpose} />,
    },
    {
      key: 'purpose',
      header: 'Purpose',
      width: '120px',
      render: (row: typeof displayItems[0]) => <PurposeBadge purpose={row.purpose} />,
    },
    {
      key: 'status',
      header: 'Status',
      width: '100px',
      render: (row: typeof displayItems[0]) => <StatusBadge status={row.status} />,
    },
    {
      key: 'amount',
      header: 'Jumlah',
      width: '140px',
      align: 'right' as const,
      render: (row: typeof displayItems[0]) => (
        <span className={[
          styles.amount,
          row.direction === 'income' ? styles.income : styles.expense,
        ].join(' ')}>
          {row.direction === 'income' ? '+' : '-'}{formatIDR(row.amount)}
        </span>
      ),
    },
  ]

  const page = filters.page ?? 1
  const totalPages = txData?.total_pages ?? 1

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Transaksi</h2>
          {txData && <p className={styles.subtitle}>{txData.total} transaksi</p>}
        </div>
        <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
          <Plus size={14} /> Tambah
        </Button>
      </div>

      <div className={styles.filterBar}>
        <div className={styles.searchWrap}>
          <Search size={14} className={styles.searchIcon} />
          <input
            className={styles.searchInput}
            placeholder="Cari transaksi…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <Select
          options={[{ value: '', label: 'Semua akun' }, ...accounts.map(a => ({ value: String(a.id), label: a.name }))]}
          value={filters.account_id ? String(filters.account_id) : ''}
          onChange={e => setFilter('account_id', e.target.value ? Number(e.target.value) : undefined)}
        />

        <Select
          options={DIRECTION_OPTIONS}
          value={filters.direction ?? ''}
          onChange={e => setFilter('direction', (e.target.value as Direction) || undefined)}
        />

        <Select
          options={PURPOSE_OPTIONS}
          value={filters.purpose ?? ''}
          onChange={e => setFilter('purpose', (e.target.value as Purpose) || undefined)}
        />

        <Select
          options={STATUS_OPTIONS}
          value={filters.status ?? ''}
          onChange={e => setFilter('status', (e.target.value as TxStatus) || undefined)}
        />

        <Select
          options={[{ value: '', label: 'Semua kategori' }, ...categories.map(c => ({ value: String(c.id), label: c.name }))]}
          value={filters.category_id ? String(filters.category_id) : ''}
          onChange={e => setFilter('category_id', e.target.value ? Number(e.target.value) : undefined)}
        />

        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>Hapus filter</Button>
        )}
      </div>

      {txState.status === 'loading' && (
        <div>{Array.from({ length: 8 }).map((_, i) => <SkeletonRow key={i} cols={7} />)}</div>
      )}

      {txState.status === 'error' && (
        <ErrorState message={txState.message} onRetry={reload} />
      )}

      {txState.status === 'ok' && (
        <>
          <Table
            columns={columns}
            rows={displayItems}
            rowKey={(r) => r.id}
            onRowClick={(row) => navigate(`/app/finance/transactions/${row.id}`)}
            emptyState={
              hasFilters ? (
                <EmptyState
                  title="Tidak ada transaksi yang cocok"
                  description="Coba ubah atau hapus filter."
                  action={<Button variant="secondary" size="sm" onClick={clearFilters}>Hapus filter</Button>}
                />
              ) : (
                <EmptyState
                  title="Belum ada transaksi"
                  description="Tambah transaksi atau impor data keuangan."
                  action={<Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>+ Tambah Transaksi</Button>}
                />
              )
            }
          />

          {txData && txData.total > 0 && (
            <div className={styles.pagination}>
              <span className={styles.paginationInfo}>
                {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, txData.total)} dari {txData.total}
              </span>
              <div className={styles.paginationBtns}>
                <Button
                  variant="secondary" size="sm"
                  disabled={page <= 1}
                  onClick={() => setFilter('page', page - 1)}
                >← Sebelumnya</Button>
                <span className={styles.pageNum}>Hal {page} / {totalPages}</span>
                <Button
                  variant="secondary" size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setFilter('page', page + 1)}
                >Berikutnya →</Button>
              </div>
            </div>
          )}
        </>
      )}

      <Drawer open={addOpen} title="Tambah Transaksi" onClose={() => setAddOpen(false)} width="480px">
        <TransactionForm
          accounts={accounts}
          categories={categories}
          onSuccess={() => {
            setAddOpen(false)
            setRev(r => r + 1)
            showToast('Transaksi berhasil ditambahkan', 'success')
          }}
          onCancel={() => setAddOpen(false)}
        />
      </Drawer>
    </div>
  )
}
