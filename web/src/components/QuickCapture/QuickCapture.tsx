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

type Phase = 'input' | 'loading' | 'result' | 'applying' | 'done' | 'error'

export function QuickCapture({ open, onClose }: Props) {
  const [text, setText] = useState('')
  const [module, setModule] = useState('workspace')
  const [phase, setPhase] = useState<Phase>('input')
  const [errorMsg, setErrorMsg] = useState('')
  const [captureResult, setCaptureResult] = useState<{ items?: unknown[]; raw?: string } | null>(null)
  const [applyResult, setApplyResult] = useState<{ created: { entity_type: string; title: string }[] } | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  function reset() {
    setText('')
    setModule('workspace')
    setPhase('input')
    setErrorMsg('')
    setCaptureResult(null)
    setApplyResult(null)
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function handleCapture(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    setPhase('loading')
    setErrorMsg('')
    try {
      const result = await captureApi.capture({ text: text.trim(), module })
      setCaptureResult(result as { items?: unknown[]; raw?: string })
      setPhase('result')
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses AI Capture')
      setPhase('error')
    }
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
            {captureResult.raw && (
              <details className={styles.rawDetail}>
                <summary>Respons mentah AI</summary>
                <pre className={styles.rawPre}>{captureResult.raw}</pre>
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
            <div className={styles.actions}>
              <Button variant="secondary" onClick={() => setPhase('input')}>Coba Lagi</Button>
              <Button variant="secondary" onClick={handleClose}>Tutup</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
