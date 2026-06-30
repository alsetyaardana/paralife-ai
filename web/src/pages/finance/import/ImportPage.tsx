import { useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Upload, CheckCircle, AlertCircle } from 'lucide-react'
import { financeAccounts, financeImport } from '../../../api/finance'
import type { ImportPreviewRow, ImportCommitRow } from '../../../api/finance'
import { useApiData } from '../../../hooks/useApiData'
import { Button } from '../../../components/Button/Button'
import { Select } from '../../../components/Select/Select'
import { useToast } from '../../../components/Toast/Toast'
import { formatIDR, formatDate } from '../financeUtils'
import styles from './ImportPage.module.css'

type Step = 'upload' | 'preview' | 'done'

export function ImportPage() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)

  const [step, setStep] = useState<Step>('upload')
  const [accountId, setAccountId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [preview, setPreview] = useState<ImportPreviewRow[] | null>(null)
  const [previewError, setPreviewError] = useState('')
  const [committing, setCommitting] = useState(false)
  const [batchId, setBatchId] = useState<number | null>(null)
  const [rowOverrides, setRowOverrides] = useState<Record<number, boolean>>({})

  const [accountsState] = useApiData((sig) => financeAccounts.list(sig), [])
  const accounts = accountsState.status === 'ok' ? accountsState.data : []

  async function handlePreview() {
    if (!file || !accountId) return
    setPreviewing(true)
    setPreviewError('')
    try {
      const result = await financeImport.previewFile(file, Number(accountId))
      setPreview(result.rows)
      setStep('preview')
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'Gagal memproses file')
    } finally {
      setPreviewing(false)
    }
  }

  async function handleCommit() {
    if (!preview || !accountId) return
    setCommitting(true)
    try {
      const rows: ImportCommitRow[] = preview
        .filter((_, i) => rowOverrides[i] !== false)
        .filter(r => r.transaction_date !== null && r.direction !== null && r.purpose !== null && r.amount !== null)
        .map(r => ({
          source_index: r.source_index,
          transaction_date: r.transaction_date!,
          description: r.description,
          amount: r.amount!,
          direction: r.direction!,
          purpose: r.purpose!,
          status: r.proposed_status ?? 'settled',
          external_id: r.external_id,
          category_name: r.category_name,
        }))
      const result = await financeImport.commit({
        account_id: Number(accountId),
        rows,
        filename: file?.name,
      })
      setBatchId(result.id)
      setStep('done')
      showToast(`${result.inserted_rows} transaksi berhasil diimpor`, 'success')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengimpor', 'error')
    } finally {
      setCommitting(false)
    }
  }

  function reset() {
    setStep('upload')
    setFile(null)
    setPreview(null)
    setPreviewError('')
    setRowOverrides({})
    setBatchId(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  const includedCount = preview
    ? preview.filter((_, i) => rowOverrides[i] !== false).length
    : 0

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <h2 className={styles.title}>Import Transaksi</h2>
        <Button variant="secondary" size="sm" onClick={() => navigate('/app/finance/import/history')}>
          Riwayat Import →
        </Button>
      </div>

      {step === 'upload' && (
        <div className={styles.uploadCard}>
          <Select
            label="Akun Tujuan"
            options={[
              { value: '', label: 'Pilih akun…' },
              ...accounts.map(a => ({ value: String(a.id), label: a.name })),
            ]}
            value={accountId}
            onChange={e => setAccountId(e.target.value)}
          />

          <div
            className={styles.dropzone}
            onClick={() => fileRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => {
              e.preventDefault()
              const f = e.dataTransfer.files[0]
              if (f) setFile(f)
            }}
          >
            <Upload size={28} className={styles.dropIcon} />
            <p className={styles.dropText}>
              {file ? file.name : 'Klik atau drag CSV/Excel ke sini'}
            </p>
            <p className={styles.dropHint}>Format: CSV BCA, Mandiri, atau OCBC</p>
            <a
              href="/finance-import-sample.csv"
              download="finance-import-sample.csv"
              onClick={e => e.stopPropagation()}
              style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-primary)', marginTop: 'var(--space-2)', textDecoration: 'underline', display: 'inline-block' }}
            >
              Unduh contoh file CSV
            </a>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className={styles.fileHidden}
            onChange={e => e.target.files?.[0] && setFile(e.target.files[0])}
          />

          {previewError && <p className={styles.error}>{previewError}</p>}

          <Button
            variant="primary"
            size="sm"
            disabled={!file || !accountId || previewing}
            onClick={handlePreview}
          >
            {previewing ? 'Memproses…' : 'Pratinjau'}
          </Button>
        </div>
      )}

      {step === 'preview' && preview && (
        <div className={styles.previewSection}>
          <div className={styles.previewHeader}>
            <p className={styles.previewInfo}>
              {includedCount} dari {preview.length} baris akan diimpor
            </p>
            <div className={styles.previewActions}>
              <Button variant="secondary" size="sm" onClick={reset}>Ganti File</Button>
              <Button variant="primary" size="sm" disabled={committing || includedCount === 0} onClick={handleCommit}>
                {committing ? 'Mengimpor…' : `Import ${includedCount} Transaksi`}
              </Button>
            </div>
          </div>

          <div className={styles.previewTable}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th><input
                    type="checkbox"
                    checked={Object.values(rowOverrides).every(v => v !== false)}
                    onChange={e => {
                      const next: Record<number, boolean> = {}
                      if (!e.target.checked) preview.forEach((_, i) => { next[i] = false })
                      setRowOverrides(next)
                    }}
                  /></th>
                  <th>Tanggal</th>
                  <th>Deskripsi</th>
                  <th>Jenis</th>
                  <th className={styles.right}>Jumlah</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((row, i) => {
                  const included = rowOverrides[i] !== false
                  return (
                    <tr key={i} className={[styles.row, !included ? styles.rowExcluded : ''].join(' ')}>
                      <td>
                        <input
                          type="checkbox"
                          checked={included}
                          onChange={e => setRowOverrides(prev => ({ ...prev, [i]: e.target.checked }))}
                        />
                      </td>
                      <td>{row.transaction_date ? formatDate(row.transaction_date) : '—'}</td>
                      <td>{row.description}</td>
                      <td>
                        <span className={row.direction === 'income' ? styles.income : styles.expense}>
                          {row.direction === 'income' ? 'Masuk' : 'Keluar'}
                        </span>
                      </td>
                      <td className={styles.right}>{row.amount !== null ? formatIDR(row.amount) : '—'}</td>
                      <td>
                        {row.is_duplicate ? (
                          <span className={styles.dupBadge}>
                            <AlertCircle size={12} /> Duplikat
                          </span>
                        ) : (
                          <span className={styles.okBadge}>
                            <CheckCircle size={12} /> OK
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {step === 'done' && (
        <div className={styles.doneCard}>
          <CheckCircle size={40} className={styles.doneIcon} />
          <h3 className={styles.doneTitle}>Import Berhasil</h3>
          <div className={styles.doneActions}>
            {batchId && (
              <Button variant="secondary" size="sm" onClick={() => navigate(`/app/finance/import/history/${batchId}`)}>
                Lihat Detail Batch
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={() => navigate('/app/finance/transactions')}>
              Lihat Transaksi
            </Button>
            <Button variant="ghost" size="sm" onClick={reset}>Import Lagi</Button>
          </div>
        </div>
      )}
    </div>
  )
}
