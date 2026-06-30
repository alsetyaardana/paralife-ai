import { useState } from 'react'
import { Button } from '../../components/Button/Button'
import styles from './backup.module.css'

export function BackupPage() {
  const [jsonLoading, setJsonLoading] = useState(false)
  const [jsonError, setJsonError] = useState('')
  const [fullLoading, setFullLoading] = useState(false)
  const [fullError, setFullError] = useState('')

  async function handleJsonExport() {
    setJsonLoading(true)
    setJsonError('')
    try {
      const response = await fetch('/api/backup/json', { credentials: 'include' })
      if (!response.ok) {
        const json = await response.json().catch(() => ({}))
        throw new Error(json.detail ?? `HTTP ${response.status}`)
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const disposition = response.headers.get('content-disposition') ?? ''
      const match = disposition.match(/filename="([^"]+)"/)
      a.href = url
      a.download = match?.[1] ?? 'paralife-ai-export.json'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? err.message : 'Gagal mengunduh export JSON')
    } finally {
      setJsonLoading(false)
    }
  }

  async function handleFullBackup() {
    setFullLoading(true)
    setFullError('')
    try {
      const response = await fetch('/api/backup/full', { credentials: 'include' })
      if (!response.ok) {
        const json = await response.json().catch(() => ({}))
        throw new Error(json.detail ?? `HTTP ${response.status}`)
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const disposition = response.headers.get('content-disposition') ?? ''
      const match = disposition.match(/filename="([^"]+)"/)
      a.href = url
      a.download = match?.[1] ?? 'paralife-ai-full-backup.zip'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err: unknown) {
      setFullError(err instanceof Error ? err.message : 'Gagal mengunduh backup')
    } finally {
      setFullLoading(false)
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>Backup & Export</h2>
        <p className={styles.pageSubtitle}>Unduh data untuk penyimpanan offline atau migrasi.</p>
      </div>

      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Export JSON</h3>
        <p className={styles.cardDesc}>
          Ekspor semua data domain (proyek, task, aktivitas, catatan, area, rutinitas, tools, dll)
          dalam format JSON. File tidak menyertakan file lampiran atau database binary.
        </p>
        {jsonError && <p className={styles.error}>{jsonError}</p>}
        <Button variant="primary" onClick={handleJsonExport} disabled={jsonLoading}>
          {jsonLoading ? 'Mengunduh…' : 'Download JSON Export'}
        </Button>
      </div>

      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Full Backup (ZIP)</h3>
        <p className={styles.cardDesc}>
          Backup lengkap berisi database SQLite dan semua file lampiran dalam satu arsip ZIP.
          Gunakan untuk pemulihan sistem atau migrasi server.
        </p>
        <div className={styles.warning}>
          Backup ini berisi database dan file lampiran. Simpan di tempat yang aman dan jangan
          bagikan ke pihak yang tidak berwenang.
        </div>
        {fullError && <p className={styles.error}>{fullError}</p>}
        <Button variant="secondary" onClick={handleFullBackup} disabled={fullLoading}>
          {fullLoading ? 'Menyiapkan backup…' : 'Download Full Backup (ZIP)'}
        </Button>
      </div>
    </div>
  )
}
