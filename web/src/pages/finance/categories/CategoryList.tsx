import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { financeCategories } from '../../../api/finance'
import type { FinanceCategory, CategoryDirection } from '../../../api/finance'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { Drawer } from '../../../components/Drawer/Drawer'
import { Badge } from '../../../components/Badge/Badge'
import { useToast } from '../../../components/Toast/Toast'
import { CategoryForm } from './CategoryForm'
import styles from './CategoryList.module.css'

export function CategoryList() {
  const { showToast } = useToast()
  const [addOpen, setAddOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<FinanceCategory | null>(null)
  const [rev, setRev] = useState(0)
  const [dirFilter, setDirFilter] = useState<CategoryDirection | ''>('')

  const [catsState, reload] = useApiData(
    (sig) => financeCategories.list(dirFilter || undefined, sig),
    [rev, dirFilter],
  )
  const cats = catsState.status === 'ok' ? catsState.data.filter(c => c.is_active) : []

  async function handleDelete(c: FinanceCategory) {
    if (!window.confirm(`Hapus kategori "${c.name}"? Transaksi yang sudah pakai kategori ini tidak akan terhapus.`)) return
    try {
      await financeCategories.archive(c.id)
      setRev(r => r + 1)
      showToast('Kategori dihapus', 'success')
    } catch {
      showToast('Gagal menghapus kategori', 'error')
    }
  }

  function dirLabel(d: CategoryDirection) {
    if (d === 'income') return <Badge color="success">Pemasukan</Badge>
    if (d === 'expense') return <Badge color="danger">Pengeluaran</Badge>
    return <Badge color="default">Keduanya</Badge>
  }

  const cols = [
    {
      key: 'name',
      header: 'Nama',
      render: (r: FinanceCategory) => <span className={styles.name}>{r.name}</span>,
    },
    {
      key: 'direction',
      header: 'Arah',
      width: '130px',
      render: (r: FinanceCategory) => dirLabel(r.direction),
    },
    {
      key: 'actions',
      header: '',
      width: '120px',
      render: (r: FinanceCategory) => (
        <div className={styles.actionsCell}>
          <Button
            variant="ghost" size="sm"
            onClick={(e) => { e.stopPropagation(); setEditTarget(r) }}
          >
            Edit
          </Button>
          <Button
            variant="ghost" size="sm"
            onClick={(e) => { e.stopPropagation(); handleDelete(r) }}
          >
            Hapus
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Kategori</h2>
          {catsState.status === 'ok' && <p className={styles.subtitle}>{cats.length} kategori</p>}
        </div>
        <div className={styles.headerRight}>
          <div className={styles.filterBtns}>
            {(['', 'income', 'expense', 'both'] as const).map(d => (
              <button
                key={d}
                className={[styles.filterBtn, dirFilter === d ? styles.filterBtnActive : ''].join(' ')}
                onClick={() => setDirFilter(d as CategoryDirection | '')}
              >
                {d === '' ? 'Semua' : d === 'income' ? 'Pemasukan' : d === 'expense' ? 'Pengeluaran' : 'Keduanya'}
              </button>
            ))}
          </div>
          <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
            <Plus size={14} /> Tambah
          </Button>
        </div>
      </div>

      {catsState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {catsState.status === 'error' && <ErrorState message={catsState.message} onRetry={reload} />}

      {catsState.status === 'ok' && (
        <Table
          columns={cols}
          rows={cats}
          rowKey={r => r.id}
          emptyState={
            <EmptyState
              title="Belum ada kategori"
              description="Tambah kategori untuk mengelompokkan transaksi."
              action={<Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>+ Tambah Kategori</Button>}
            />
          }
        />
      )}

      <Drawer open={addOpen} title="Tambah Kategori" onClose={() => setAddOpen(false)} width="400px">
        <CategoryForm
          onSuccess={() => {
            setAddOpen(false)
            setRev(r => r + 1)
            showToast('Kategori ditambahkan', 'success')
          }}
          onCancel={() => setAddOpen(false)}
        />
      </Drawer>

      <Drawer open={!!editTarget} title="Edit Kategori" onClose={() => setEditTarget(null)} width="400px">
        <CategoryForm
          initial={editTarget ?? undefined}
          onSuccess={() => {
            setEditTarget(null)
            setRev(r => r + 1)
            showToast('Kategori diperbarui', 'success')
          }}
          onCancel={() => setEditTarget(null)}
        />
      </Drawer>
    </div>
  )
}
