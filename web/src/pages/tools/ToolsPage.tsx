import { useState } from 'react'
import { ExternalLink, Plus, Pencil, Trash2 } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import { toolsApi } from '../../api/tools'
import type { Tool } from '../../api/tools'
import { Button } from '../../components/Button/Button'
import { Input } from '../../components/Input/Input'
import { Drawer } from '../../components/Drawer/Drawer'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import { EmptyState } from '../../components/EmptyState/EmptyState'
import { useToast } from '../../components/Toast/Toast'
import styles from './tools.module.css'
import { usePageTitle } from '../../shell/ShellTitleContext'

interface FormState {
  title: string
  url: string
  icon: string
  sort_order: string
}

function isValidUrl(url: string): boolean {
  if (!url.trim()) return true
  try {
    const parsed = new URL(url.trim())
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

export function ToolsPage() {
  usePageTitle('Tools')
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<Tool | null>(null)
  const [form, setForm] = useState<FormState>({ title: '', url: '', icon: '', sort_order: '0' })
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const [toolsState, reload] = useApiData(
    (sig) => toolsApi.list(sig),
    [rev],
  )

  const tools: Tool[] = toolsState.status === 'ok' ? toolsState.data.tools : []

  function openAdd() {
    setEditing(null)
    setForm({ title: '', url: '', icon: '', sort_order: String(tools.length) })
    setFormError('')
    setDrawerOpen(true)
  }

  function openEdit(tool: Tool) {
    setEditing(tool)
    setForm({ title: tool.title, url: tool.url, icon: tool.icon, sort_order: String(tool.sort_order) })
    setFormError('')
    setDrawerOpen(true)
  }

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(prev => ({ ...prev, [k]: v }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) { setFormError('Judul wajib diisi'); return }
    if (!isValidUrl(form.url)) { setFormError('URL tidak valid. Harus diawali https:// atau http://'); return }
    setSubmitting(true)
    setFormError('')
    try {
      const payload = {
        title: form.title.trim(),
        url: form.url.trim(),
        icon: form.icon.trim(),
        sort_order: Number(form.sort_order) || 0,
      }
      if (editing) {
        await toolsApi.update(editing.id, payload)
        showToast('Tool berhasil diperbarui', 'success')
      } else {
        await toolsApi.create(payload)
        showToast('Tool berhasil ditambahkan', 'success')
      }
      setDrawerOpen(false)
      setRev(r => r + 1)
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan tool')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(tool: Tool) {
    if (!window.confirm(`Hapus tool "${tool.title}"?`)) return
    try {
      await toolsApi.delete(tool.id)
      showToast('Tool dihapus', 'success')
      setRev(r => r + 1)
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus tool', 'error')
    }
  }

  function openUrl(url: string) {
    if (!url) return
    try {
      const parsed = new URL(url)
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        window.open(url, '_blank', 'noopener,noreferrer')
      }
    } catch {
      // invalid URL — do nothing
    }
  }

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Tools</h2>
          {toolsState.status === 'ok' && (
            <p className={styles.pageSubtitle}>{tools.length} shortcut</p>
          )}
        </div>
        <Button variant="primary" size="sm" onClick={openAdd}>
          <Plus size={14} /> Tambah Tool
        </Button>
      </div>

      {toolsState.status === 'loading' && (
        <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={3} />)}</div>
      )}

      {toolsState.status === 'error' && (
        <ErrorState message={toolsState.message} onRetry={reload} />
      )}

      {toolsState.status === 'ok' && tools.length === 0 && (
        <EmptyState
          title="Belum ada tool"
          description="Tambahkan shortcut ke tools yang sering Anda gunakan."
          action={<Button variant="primary" size="sm" onClick={openAdd}>+ Tambah Tool</Button>}
        />
      )}

      {toolsState.status === 'ok' && tools.length > 0 && (
        <div className={styles.toolGrid}>
          {tools.map(tool => (
            <div key={tool.id} className={styles.toolCard}>
              <div className={styles.toolIcon}>{tool.icon || '🔗'}</div>
              <div className={styles.toolInfo}>
                <div className={styles.toolTitle}>{tool.title}</div>
                {tool.url && (
                  <div className={styles.toolUrl}>{tool.url}</div>
                )}
              </div>
              <div className={styles.toolActions}>
                {tool.url && (
                  <button
                    className={styles.iconBtn}
                    onClick={() => openUrl(tool.url)}
                    title="Buka"
                    aria-label="Buka URL"
                  >
                    <ExternalLink size={15} />
                  </button>
                )}
                <button
                  className={styles.iconBtn}
                  onClick={() => openEdit(tool)}
                  title="Edit"
                  aria-label="Edit tool"
                >
                  <Pencil size={15} />
                </button>
                <button
                  className={[styles.iconBtn, styles.iconBtnDanger].join(' ')}
                  onClick={() => handleDelete(tool)}
                  title="Hapus"
                  aria-label="Hapus tool"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Drawer
        open={drawerOpen}
        title={editing ? 'Edit Tool' : 'Tambah Tool'}
        onClose={() => setDrawerOpen(false)}
        width="400px"
      >
        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.formField}>
            <label className={[styles.formLabel, styles.formLabelRequired].join(' ')}>Judul</label>
            <Input value={form.title} onChange={e => set('title', e.target.value)} placeholder="Nama tool" />
          </div>
          <div className={styles.formField}>
            <label className={styles.formLabel}>URL</label>
            <Input value={form.url} onChange={e => set('url', e.target.value)} placeholder="https://example.com" />
            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
              Harus diawali https:// atau http://
            </span>
          </div>
          <div className={styles.formRow}>
            <div className={styles.formField}>
              <label className={styles.formLabel}>Ikon (emoji)</label>
              <Input value={form.icon} onChange={e => set('icon', e.target.value)} placeholder="🔧" maxLength={10} />
            </div>
            <div className={styles.formField}>
              <label className={styles.formLabel}>Urutan</label>
              <Input type="number" min="0" value={form.sort_order} onChange={e => set('sort_order', e.target.value)} />
            </div>
          </div>

          {formError && <p className={styles.formError}>{formError}</p>}

          <div className={styles.formActions}>
            <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)} disabled={submitting}>Batal</Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Menyimpan…' : editing ? 'Simpan' : 'Tambah'}
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  )
}
