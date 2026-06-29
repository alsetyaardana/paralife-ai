import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { financeImport } from '../../../api/finance'
import { Button } from '../../../components/Button/Button'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { formatDate } from '../financeUtils'
import styles from './ImportBatchDetail.module.css'

export function ImportBatchDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [batchState, reload] = useApiData(
    (sig) => financeImport.getBatch(Number(id), sig),
    [id],
  )

  return (
    <div className={styles.root}>
      <div className={styles.topBar}>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/finance/import/history')}>
          <ArrowLeft size={14} /> Riwayat Import
        </Button>
      </div>

      {batchState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {batchState.status === 'error' && <ErrorState message={batchState.message} onRetry={reload} />}

      {batchState.status === 'ok' && (() => {
        const batch = batchState.data
        return (
          <>
            <div className={styles.meta}>
              <h2 className={styles.title}>Batch #{batch.id}</h2>
              <div className={styles.metaFields}>
                <span>File: <strong>{batch.filename ?? '—'}</strong></span>
                <span>Tanggal: <strong>{formatDate(batch.created_at)}</strong></span>
                <span>Total baris: <strong>{batch.total_rows}</strong></span>
                <span>Diimpor: <strong>{batch.inserted_rows}</strong></span>
                <span>Dilewati: <strong>{batch.skipped_rows}</strong></span>
                <span>Error: <strong>{batch.error_rows}</strong></span>
              </div>
              {batch.notes && <p className={styles.batchNotes}>{batch.notes}</p>}
            </div>

            {batch.rows && batch.rows.length > 0 && (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>External ID</th>
                    <th>Transaction ID</th>
                    <th>Outcome</th>
                    <th>Warnings</th>
                  </tr>
                </thead>
                <tbody>
                  {batch.rows.map((row) => (
                    <tr key={row.source_index} className={styles.row}>
                      <td className={styles.idx}>{row.source_index}</td>
                      <td>{row.external_id ?? '—'}</td>
                      <td>
                        {row.transaction_id ? (
                          <button
                            className={styles.link}
                            onClick={() => navigate(`/app/finance/transactions/${row.transaction_id}`)}
                          >
                            #{row.transaction_id}
                          </button>
                        ) : '—'}
                      </td>
                      <td>{row.outcome}</td>
                      <td className={styles.warnings}>{row.warnings || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )
      })()}
    </div>
  )
}
