import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { financeImport } from '../../../api/finance'
import { Table } from '../../../components/Table/Table'
import { Button } from '../../../components/Button/Button'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import type { ImportBatch } from '../../../api/finance'
import { formatDate } from '../financeUtils'
import styles from './ImportHistoryList.module.css'

export function ImportHistoryList() {
  const navigate = useNavigate()
  const [batchesState, reload] = useApiData((sig) => financeImport.listBatches(sig), [])
  const batches = batchesState.status === 'ok' ? batchesState.data : []

  const cols = [
    {
      key: 'id',
      header: 'ID',
      width: '60px',
      render: (r: ImportBatch) => <span className={styles.id}>#{r.id}</span>,
    },
    {
      key: 'filename',
      header: 'File',
      render: (r: ImportBatch) => <span>{r.filename ?? '—'}</span>,
    },
    {
      key: 'count',
      header: 'Baris',
      width: '90px',
      render: (r: ImportBatch) => <span>{r.total_rows}</span>,
    },
    {
      key: 'inserted',
      header: 'Diimpor',
      width: '90px',
      render: (r: ImportBatch) => <span>{r.inserted_rows}</span>,
    },
    {
      key: 'date',
      header: 'Tanggal Import',
      width: '150px',
      render: (r: ImportBatch) => <span>{formatDate(r.created_at)}</span>,
    },
  ]

  return (
    <div className={styles.root}>
      <div className={styles.topBar}>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/finance/import')}>
          <ArrowLeft size={14} /> Kembali
        </Button>
        <h2 className={styles.title}>Riwayat Import</h2>
      </div>

      {batchesState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {batchesState.status === 'error' && <ErrorState message={batchesState.message} onRetry={reload} />}

      {batchesState.status === 'ok' && (
        <Table
          columns={cols}
          rows={batches}
          rowKey={r => r.id}
          onRowClick={r => navigate(`/app/finance/import/history/${r.id}`)}
          emptyState={
            <EmptyState
              title="Belum ada riwayat import"
              description="Import transaksi dari file CSV/Excel bank."
              action={<Button variant="primary" size="sm" onClick={() => navigate('/app/finance/import')}>Import Sekarang</Button>}
            />
          }
        />
      )}
    </div>
  )
}
