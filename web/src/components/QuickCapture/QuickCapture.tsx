import { useRef, useState } from 'react'
import { captureApi } from '../../api/capture'
import { Button } from '../Button/Button'
import { Select } from '../Select/Select'
import styles from './QuickCapture.module.css'

interface Props {
  open: boolean
  onClose: () => void
}

const MODULE_OPTIONS = [
  { value: 'workspace', label: 'Workspace' },
  { value: 'ardspace', label: 'Ardspace' },
]

const MAX_ATTEMPTS = 3

type Phase = 'input' | 'loading' | 'result' | 'applying' | 'done' | 'error'

export function QuickCapture({ open, onClose }: Props) {
  const [text, setText] = useState('')
  const [module, setModule] = useState('workspace')
  const [phase, setPhase] = useState<Phase>('input')
  const [errorMsg, setErrorMsg] = useState('')
  const [attempts, setAttempts] = useState(0)
  const [captureResult, setCaptureResult] = useState<{ items?: unknown[]; raw?: unknown } | null>(null)
  const [applyResult, setApplyResult] = useState<{ created: { entity_type: string; title: string }[] } | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  function reset() {
    setText('')
    setModule('workspace')
    setPhase('input')
    setErrorMsg('')
    setAttempts(0)
    setCaptureResult(null)
    setApplyResult(null)
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function runCapture(currentText: string) {
    setPhase('loading')
    setErrorMsg('')
    try {
      const result = await captureApi.capture({ text: currentText, module })
      setCaptureResult(result as { items?: unknown[]; raw?: unknown })
      setPhase('result')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal memproses AI Capture'
      setErrorMsg(msg)
      setAttempts(prev => prev + 1)
      setPhase('error')
    }
  }

  async function handleCapture(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setAttempts(0)
    await runCapture(text.trim())
  }

  async function handleRetry() {
    await runCapture(text.trim())
  }

  async function handleApply() {
    if (!captureResult?.items?.length) return
    setPhase('applying')
    try {
      const result = await captureApi.apply({ items: captureResult.items as unknown[] })
      setApplyResult(result)
      setPhase('done')
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menerapkan hasil capture')
      setPhase('error')
    }
  }

  if (!open) return null

  const canRetry = attempts < MAX_ATTEMPTS

  return (
    <div className={styles.overlay} onClick={e => { if (e.target === e.currentTarget) handleClose() }}>
      <div className={styles.panel} role="dialog" aria-modal="true" aria-label="Quick Capture">
        <div className={styles.header}>
          <h2 className={styles.title}>Quick Capture</h2>
          <button className={styles.closeBtn} onClick={handleClose} aria-label="Tutup">✕</button>
        </div>

        {phase === 'input' && (
          <form onSubmit={handleCapture} className={styles.body}>
            <div className={styles.field}>
              <label className={styles.label}>Modul tujuan</label>
              <Select options={MODULE_OPTIONS} value={module} onChange={e => setModule(e.target.value)} />
            </div>
            <div className={styles.field}>
              <label className={styles.label}>Apa yang ingin Anda buat?</label>
              <textarea
                ref={textareaRef}
                className={styles.textarea}
                value={text}
                onChange={e => setText(e.target.value)}
                placeholder="Contoh: Buat proyek website baru dengan 3 task: desain, development, dan testing"
                rows={5}
                autoFocus
              />
            </div>
            <div className={styles.actions}>
              <Button type="button" variant="secondary" onClick={handleClose}>Batal</Button>
              <Button type="submit" variant="primary" disabled={!text.trim()}>
                Proses AI Capture
              </Button>
            </div>
          </form>
        )}

        {phase === 'loading' && (
          <div className={styles.body}>
            <div className={styles.loadingWrap}>
              <div className={styles.spinner} />
              <p className={styles.loadingText}>AI sedang memproses permintaan Anda…</p>
            </div>
          </div>
        )}

        {phase === 'result' && captureResult && (
          <div className={styles.body}>
            <p className={styles.resultHeading}>AI akan membuat:</p>
            {captureResult.items && captureResult.items.length > 0 ? (
              <div className={styles.itemList}>
                {(captureResult.items as Array<Record<string, unknown>>).map((item, i) => (
                  <div key={i} className={styles.itemRow}>
                    <span className={styles.itemType}>{String(item.entity_type ?? item.entity ?? '?')}</span>
                    <span className={styles.itemTitle}>{String(item.title ?? item.name ?? '—')}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)' }}>
                Tidak ada item yang dapat dibuat dari teks ini.
              </p>
            )}
            {Boolean(captureResult.raw) && (
              <details className={styles.rawDetail}>
                <summary>Respons mentah AI</summary>
                <pre className={styles.rawPre}>{JSON.stringify(captureResult.raw, null, 2)}</pre>
              </details>
            )}
            <div className={styles.actions}>
              <Button variant="secondary" onClick={() => setPhase('input')}>Revisi</Button>
              <Button variant="primary" onClick={handleApply} disabled={!captureResult.items?.length}>
                Terapkan
              </Button>
            </div>
          </div>
        )}

        {phase === 'applying' && (
          <div className={styles.body}>
            <div className={styles.loadingWrap}>
              <div className={styles.spinner} />
              <p className={styles.loadingText}>Menyimpan data…</p>
            </div>
          </div>
        )}

        {phase === 'done' && applyResult && (
          <div className={styles.body}>
            <div className={styles.successWrap}>
              <div className={styles.successIcon}>✓</div>
              <p className={styles.successText}>
                {applyResult.created.length} item berhasil dibuat
              </p>
            </div>
            <div className={styles.itemList}>
              {applyResult.created.map((item, i) => (
                <div key={i} className={styles.itemRow}>
                  <span className={styles.itemType}>{item.entity_type}</span>
                  <span className={styles.itemTitle}>{item.title}</span>
                </div>
              ))}
            </div>
            <div className={styles.actions}>
              <Button variant="secondary" onClick={reset}>Capture Lagi</Button>
              <Button variant="primary" onClick={handleClose}>Selesai</Button>
            </div>
          </div>
        )}

        {phase === 'error' && (
          <div className={styles.body}>
            <p className={styles.errorText}>{errorMsg}</p>
            {!canRetry && (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--color-text-muted)', marginTop: 'var(--space-2)' }}>
                Sudah {MAX_ATTEMPTS} kali percobaan. Periksa koneksi atau coba lagi nanti.
              </p>
            )}
            <div className={styles.actions}>
              <Button variant="secondary" onClick={() => setPhase('input')}>Edit Teks</Button>
              {canRetry && (
                <Button variant="primary" onClick={handleRetry}>
                  Coba Lagi ({attempts}/{MAX_ATTEMPTS})
                </Button>
              )}
              {!canRetry && (
                <Button variant="secondary" onClick={handleClose}>Tutup</Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
