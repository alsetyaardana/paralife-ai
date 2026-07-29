import { useEffect, useMemo, useState } from 'react'
import { Modal } from '../../components/Modal/Modal'
import { Button } from '../../components/Button/Button'
import { Input } from '../../components/Input/Input'
import { mcpApi } from '../../api/mcp'
import type { McpToolInfo } from '../../api/mcp'
import styles from './settings.module.css'

interface McpToolsModalProps {
  open: boolean
  onClose: () => void
  disabledTools: string[]
  onSave: (disabledTools: string[]) => Promise<void>
}

interface ToolGroup {
  title: string
  tools: McpToolInfo[]
}

// Grouping is presentation-only (no backend concept of "modules") — tools
// are bucketed by function-name prefix so the ~29-tool list in the popup
// reads as Workspace/Ardspace, Ardfinance, Notes, and everything else,
// instead of one long flat list.
const WORKSPACE_PREFIXES = ['task', 'activity', 'project', 'routine', 'area', 'timebox', 'command_day', 'status', 'category', 'categories']
const FINANCE_PREFIXES = ['finance']
const NOTES_PREFIXES = ['note']

function groupName(toolName: string): string {
  if (FINANCE_PREFIXES.some(p => toolName.includes(p))) return 'Ardfinance'
  if (NOTES_PREFIXES.some(p => toolName.includes(p))) return 'Notes'
  if (WORKSPACE_PREFIXES.some(p => toolName.includes(p))) return 'Workspace / Ardspace'
  return 'Lainnya'
}

const GROUP_ORDER = ['Workspace / Ardspace', 'Ardfinance', 'Notes', 'Lainnya']

export function McpToolsModal({ open, onClose, disabledTools, onSave }: McpToolsModalProps) {
  const [tools, setTools] = useState<McpToolInfo[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [disabled, setDisabled] = useState<Set<string>>(new Set(disabledTools))
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setDisabled(new Set(disabledTools))
    setSearch('')
    setLoading(true)
    setLoadError('')
    mcpApi.listTools()
      .then(data => setTools(data.tools))
      .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : 'Gagal memuat daftar tools'))
      .finally(() => setLoading(false))
  }, [open, disabledTools])

  const groups: ToolGroup[] = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = q
      ? tools.filter(t => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q))
      : tools
    const byGroup = new Map<string, McpToolInfo[]>()
    for (const t of filtered) {
      const g = groupName(t.name)
      if (!byGroup.has(g)) byGroup.set(g, [])
      byGroup.get(g)!.push(t)
    }
    return GROUP_ORDER
      .filter(g => byGroup.has(g))
      .map(g => ({ title: g, tools: byGroup.get(g)!.sort((a, b) => a.name.localeCompare(b.name)) }))
  }, [tools, search])

  function toggle(name: string) {
    setDisabled(prev => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  async function handleSave() {
    setSaving(true)
    try {
      await onSave(Array.from(disabled))
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const enabledCount = tools.length - disabled.size

  return (
    <Modal open={open} title="Kelola MCP Tools" onClose={onClose} width="600px">
      <div className={styles.toolsModalBody}>
        <p className={styles.hint}>
          Nonaktifkan tool MCP yang tidak ingin diekspos ke AI client. Perubahan berlaku dalam
          beberapa detik tanpa perlu restart backend.
        </p>

        {loading && <p className={styles.hint}>Memuat daftar tools…</p>}
        {loadError && <p className={styles.formError}>{loadError}</p>}

        {!loading && !loadError && (
          <>
            <div className={styles.toolsSearchRow}>
              <Input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Cari tool…"
              />
              <span className={styles.toolsSummary}>{enabledCount}/{tools.length} aktif</span>
            </div>

            <div className={styles.toolsList}>
              {groups.map(group => (
                <div key={group.title} className={styles.toolsGroup}>
                  <div className={styles.toolsGroupTitle}>{group.title}</div>
                  {group.tools.map(tool => (
                    <label key={tool.name} className={styles.toolRow}>
                      <input
                        type="checkbox"
                        checked={!disabled.has(tool.name)}
                        onChange={() => toggle(tool.name)}
                      />
                      <div>
                        <div className={styles.toolName}>{tool.name}</div>
                        {tool.description && <div className={styles.toolDescription}>{tool.description}</div>}
                      </div>
                    </label>
                  ))}
                </div>
              ))}
              {groups.length === 0 && <p className={styles.hint}>Tidak ada tool yang cocok.</p>}
            </div>
          </>
        )}

        <div className={styles.formActions}>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>Batal</Button>
          <Button type="button" variant="primary" size="sm" onClick={handleSave} disabled={saving || loading}>
            {saving ? 'Menyimpan…' : 'Simpan'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
