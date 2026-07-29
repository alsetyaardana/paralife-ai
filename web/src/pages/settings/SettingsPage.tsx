import { useEffect, useState } from 'react'
import { settingsApi } from '../../api/settings'
import type { AISettings, AISettingsIn } from '../../api/settings'
import { mcpApi } from '../../api/mcp'
import type { McpOAuthClient, McpToken } from '../../api/mcp'
import { McpToolsModal } from './McpToolsModal'
import { Button } from '../../components/Button/Button'
import { Input } from '../../components/Input/Input'
import { Select } from '../../components/Select/Select'
import { useSession } from '../../session/SessionContext'
import { useToast } from '../../components/Toast/Toast'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import styles from './settings.module.css'
import { usePageTitle } from '../../shell/ShellTitleContext'

const AI_MODE_OPTIONS = [
  { value: 'deepseek', label: 'DeepSeek' },
  { value: 'gemini', label: 'Gemini' },
  { value: 'chatgpt', label: 'ChatGPT' },
  { value: 'custom', label: 'Custom API' },
]

interface KeyField {
  label: string
  maskedKey: string
  configured: boolean
  inputKey: keyof FormState
  clearKey: keyof FormState
}

interface FormState {
  ai_capture_mode: string
  bearer_token: string
  deepseek_api_key: string
  gemini_api_key: string
  chatgpt_api_key: string
  custom_api_key: string
  custom_api_url: string
  clear_token: boolean
  clear_deepseek_key: boolean
  clear_gemini_key: boolean
  clear_chatgpt_key: boolean
  clear_custom_key: boolean
}

function buildForm(s: AISettings): FormState {
  return {
    ai_capture_mode: s.ai_capture_mode,
    bearer_token: '',
    deepseek_api_key: '',
    gemini_api_key: '',
    chatgpt_api_key: '',
    custom_api_key: '',
    custom_api_url: s.custom_api_url,
    clear_token: false,
    clear_deepseek_key: false,
    clear_gemini_key: false,
    clear_chatgpt_key: false,
    clear_custom_key: false,
  }
}

export function SettingsPage() {
  usePageTitle('Settings')
  const { session } = useSession()
  const { showToast } = useToast()
  const [aiSettings, setAiSettings] = useState<AISettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [form, setForm] = useState<FormState | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [testing, setTesting] = useState(false)
  const [mcpTokens, setMcpTokens] = useState<McpToken[]>([])
  const [mcpLabel, setMcpLabel] = useState('')
  const [mcpCreating, setMcpCreating] = useState(false)
  const [newMcpToken, setNewMcpToken] = useState('')
  const [oauthClients, setOauthClients] = useState<McpOAuthClient[]>([])
  const [toolsModalOpen, setToolsModalOpen] = useState(false)

  async function loadSettings() {
    setLoading(true)
    setLoadError('')
    try {
      const data = await settingsApi.getAI()
      setAiSettings(data)
      setForm(buildForm(data))
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat settings')
    } finally {
      setLoading(false)
    }
  }

  async function loadMcpTokens() {
    try {
      const data = await mcpApi.listTokens()
      setMcpTokens(data.tokens)
    } catch {
      // Non-fatal: MCP section just stays empty if this fails.
    }
  }

  async function loadOAuthClients() {
    try {
      const data = await mcpApi.listOAuthClients()
      setOauthClients(data.clients)
    } catch {
      // Non-fatal: section just stays empty if this fails.
    }
  }

  useEffect(() => { loadSettings(); loadMcpTokens(); loadOAuthClients() }, [])

  function set<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm(prev => prev ? { ...prev, [k]: v } : prev)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form) return
    setSaving(true)
    setSaveError('')
    try {
      const payload: AISettingsIn = {
        ai_capture_mode: form.ai_capture_mode,
        custom_api_url: form.custom_api_url,
        clear_token: form.clear_token,
        clear_deepseek_key: form.clear_deepseek_key,
        clear_gemini_key: form.clear_gemini_key,
        clear_chatgpt_key: form.clear_chatgpt_key,
        clear_custom_key: form.clear_custom_key,
      }
      if (form.bearer_token) payload.bearer_token = form.bearer_token
      if (form.deepseek_api_key) payload.deepseek_api_key = form.deepseek_api_key
      if (form.gemini_api_key) payload.gemini_api_key = form.gemini_api_key
      if (form.chatgpt_api_key) payload.chatgpt_api_key = form.chatgpt_api_key
      if (form.custom_api_key) payload.custom_api_key = form.custom_api_key
      await settingsApi.updateAI(payload)
      showToast('Settings berhasil disimpan', 'success')
      await loadSettings()
    } catch (err: unknown) {
      setSaveError(err instanceof Error ? err.message : 'Gagal menyimpan settings')
    } finally {
      setSaving(false)
    }
  }

  async function handleTest() {
    setTesting(true)
    try {
      const result = await settingsApi.testAI()
      if (result.ok) {
        showToast('Koneksi AI berhasil', 'success')
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Koneksi AI gagal', 'error')
    } finally {
      setTesting(false)
    }
  }

  async function handleCreateMcpToken() {
    setMcpCreating(true)
    try {
      const created = await mcpApi.createToken(mcpLabel.trim() || 'MCP Client')
      setNewMcpToken(created.token)
      setMcpLabel('')
      await loadMcpTokens()
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal membuat token MCP', 'error')
    } finally {
      setMcpCreating(false)
    }
  }

  async function handleRevokeMcpToken(id: number) {
    try {
      await mcpApi.revokeToken(id)
      await loadMcpTokens()
      showToast('Token MCP dicabut', 'success')
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mencabut token', 'error')
    }
  }

  async function handleDisconnectOAuthClient(clientId: string) {
    try {
      await mcpApi.disconnectOAuthClient(clientId)
      await loadOAuthClients()
      showToast('Client MCP diputus', 'success')
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal memutus client', 'error')
    }
  }

  async function handleSaveDisabledTools(disabledTools: string[]) {
    try {
      await settingsApi.updateAI({ disabled_mcp_tools: disabledTools })
      showToast('Konfigurasi MCP tools disimpan', 'success')
      await loadSettings()
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi MCP tools', 'error')
      throw err
    }
  }

  function handleLogout() {
    const formEl = document.createElement('form')
    formEl.method = 'POST'
    formEl.action = '/logout'
    document.body.appendChild(formEl)
    formEl.submit()
  }

  const username = session.status === 'authenticated' ? session.user.username : ''

  if (loading) {
    return <div>{Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} cols={2} />)}</div>
  }

  if (loadError) {
    return <ErrorState message={loadError} onRetry={loadSettings} />
  }

  if (!form || !aiSettings) return null

  const keyFields: KeyField[] = [
    {
      label: 'Bearer Token (API Auth)',
      maskedKey: aiSettings.token_configured ? '••••••••' : '',
      configured: aiSettings.token_configured,
      inputKey: 'bearer_token',
      clearKey: 'clear_token',
    },
    {
      label: 'DeepSeek API Key',
      maskedKey: aiSettings.masked_deepseek_key,
      configured: aiSettings.deepseek_configured,
      inputKey: 'deepseek_api_key',
      clearKey: 'clear_deepseek_key',
    },
    {
      label: 'Gemini API Key',
      maskedKey: aiSettings.masked_gemini_key,
      configured: aiSettings.gemini_configured,
      inputKey: 'gemini_api_key',
      clearKey: 'clear_gemini_key',
    },
    {
      label: 'ChatGPT API Key',
      maskedKey: aiSettings.masked_chatgpt_key,
      configured: aiSettings.chatgpt_configured,
      inputKey: 'chatgpt_api_key',
      clearKey: 'clear_chatgpt_key',
    },
    {
      label: 'Custom API Key',
      maskedKey: aiSettings.masked_custom_key,
      configured: aiSettings.custom_configured,
      inputKey: 'custom_api_key',
      clearKey: 'clear_custom_key',
    },
  ]

  return (
    <div className={styles.root}>
      <div className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>Settings</h2>
      </div>

      {/* Profile section */}
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Profil & Sesi</h3>
        <div className={styles.profileRow}>
          <div className={styles.avatar}>{username.slice(0, 1).toUpperCase()}</div>
          <div>
            <div className={styles.profileName}>{username}</div>
            <div className={styles.profileRole}>Administrator</div>
          </div>
          <Button variant="secondary" size="sm" onClick={handleLogout}>Keluar</Button>
        </div>
      </section>

      {/* AI Settings */}
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>AI & Integrasi</h3>
        <form onSubmit={handleSave} className={styles.form}>
          <div className={styles.formField}>
            <label className={styles.formLabel}>AI Capture Mode</label>
            <Select
              options={AI_MODE_OPTIONS}
              value={form.ai_capture_mode}
              onChange={e => set('ai_capture_mode', e.target.value)}
            />
            <span className={styles.hint}>
              Mode AI yang digunakan untuk Quick Capture. Model aktif: {aiSettings.deepseek_model}
            </span>
          </div>

          <div className={styles.formField}>
            <label className={styles.formLabel}>Custom API URL</label>
            <Input
              value={form.custom_api_url}
              onChange={e => set('custom_api_url', e.target.value)}
              placeholder="https://your-custom-llm-api.com/v1/chat/completions"
            />
            <span className={styles.hint}>Hanya diperlukan jika mode = Custom API.</span>
          </div>

          <div className={styles.divider} />
          <p className={styles.sectionSubtitle}>Kunci API</p>
          <p className={styles.hint}>
            Kunci yang sudah tersimpan ditampilkan dalam bentuk samar. Isi kolom baru untuk memperbarui.
            Centang "Hapus" untuk menghapus kunci yang sudah ada.
          </p>

          {keyFields.map(field => (
            <div key={field.inputKey} className={styles.keyField}>
              <label className={styles.formLabel}>{field.label}</label>
              <div className={styles.keyRow}>
                {field.configured && !form[field.clearKey] ? (
                  <div className={styles.maskedKey}>{field.maskedKey || '(tersimpan)'}</div>
                ) : null}
                <Input
                  type="password"
                  value={form[field.inputKey] as string}
                  onChange={e => set(field.inputKey, e.target.value as FormState[typeof field.inputKey])}
                  placeholder={field.configured ? 'Masukkan kunci baru untuk mengganti' : 'Masukkan kunci API'}
                />
              </div>
              {field.configured && (
                <label className={styles.clearLabel}>
                  <input
                    type="checkbox"
                    checked={form[field.clearKey] as boolean}
                    onChange={e => set(field.clearKey, e.target.checked as FormState[typeof field.clearKey])}
                  />
                  {' '}Hapus kunci yang tersimpan
                </label>
              )}
            </div>
          ))}

          {saveError && <p className={styles.formError}>{saveError}</p>}

          <div className={styles.formActions}>
            <Button type="button" variant="secondary" size="sm" onClick={handleTest} disabled={testing}>
              {testing ? 'Menguji…' : 'Uji Koneksi AI'}
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan Settings'}
            </Button>
          </div>
        </form>
      </section>

      {/* MCP tokens */}
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>MCP Access</h3>

        <div className={styles.mcpSubsection}>
          <p className={styles.sectionSubtitle}>Tools MCP</p>
          <p className={styles.hint}>
            Pilih tool mana yang boleh dipanggil oleh AI client melalui MCP
            ({aiSettings.disabled_mcp_tools.length} dinonaktifkan).
          </p>
          <div className={[styles.profileRow, styles.profileRowCompact].join(' ')}>
            <div className={styles.hint}>Kelola tool mana yang aktif/nonaktif.</div>
            <Button variant="secondary" size="sm" onClick={() => setToolsModalOpen(true)}>
              Kelola MCP Tools
            </Button>
          </div>
        </div>

        <div className={styles.divider} />

        <div className={styles.mcpSubsection}>
          <p className={styles.sectionSubtitle}>Client Tersambung (OAuth)</p>
          <p className={styles.hint}>
            Client yang terhubung lewat login + izin (mis. Claude Desktop/Code, claude.ai) — bukan
            lewat token manual. Putuskan di sini kalau sudah tidak dipakai.
          </p>
          {oauthClients.length === 0 ? (
            <p className={styles.hint}>Belum ada client yang tersambung lewat OAuth.</p>
          ) : (
            <div>
              {oauthClients.map(client => (
                <div key={client.client_id} className={[styles.profileRow, styles.profileRowCompact].join(' ')}>
                  <div>
                    <div className={styles.profileName}>{client.client_name}</div>
                    <div className={styles.profileRole}>
                      {client.connected_at ? `Tersambung sejak ${new Date(client.connected_at).toLocaleString('id-ID')}` : ''}
                      {client.last_active_at ? ` · Terakhir aktif ${new Date(client.last_active_at).toLocaleString('id-ID')}` : ''}
                    </div>
                  </div>
                  <Button variant="danger" size="sm" onClick={() => handleDisconnectOAuthClient(client.client_id)}>
                    Putuskan
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={styles.divider} />

        <div className={styles.mcpSubsection}>
          <p className={styles.sectionSubtitle}>Token Manual (Bearer)</p>
          <p className={styles.hint}>
            Token untuk MCP client yang tidak lewat alur OAuth. Token hanya ditampilkan sekali saat
            dibuat — simpan baik-baik.
          </p>

          {newMcpToken && (
            <div className={styles.maskedKey}>
              {newMcpToken}
            </div>
          )}

          <div className={styles.tokenCreateRow}>
            <Input
              value={mcpLabel}
              onChange={e => setMcpLabel(e.target.value)}
              placeholder="Nama client, mis. Claude Desktop"
            />
            <Button type="button" variant="primary" size="sm" onClick={handleCreateMcpToken} disabled={mcpCreating}>
              {mcpCreating ? 'Membuat…' : 'Generate Token'}
            </Button>
          </div>

          {mcpTokens.length === 0 ? (
            <p className={styles.hint}>Belum ada token manual.</p>
          ) : (
            <div>
              {mcpTokens.map(token => (
                <div key={token.id} className={[styles.profileRow, styles.profileRowCompact].join(' ')}>
                  <div>
                    <div className={styles.profileName}>{token.label}</div>
                    <div className={styles.profileRole}>
                      Dibuat {new Date(token.created_at).toLocaleString('id-ID')}
                      {token.last_used_at ? ` · Terakhir dipakai ${new Date(token.last_used_at).toLocaleString('id-ID')}` : ''}
                    </div>
                  </div>
                  <Button variant="danger" size="sm" onClick={() => handleRevokeMcpToken(token.id)}>
                    Cabut
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Backup nav */}
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Backup & Export</h3>
        <p className={styles.hint}>Unduh backup data untuk penyimpanan offline.</p>
        <div className={styles.formActions} style={{ justifyContent: 'flex-start' }}>
          <a href="/app/backup">
            <Button variant="secondary" size="sm">Buka halaman Backup</Button>
          </a>
        </div>
      </section>

      <McpToolsModal
        open={toolsModalOpen}
        onClose={() => setToolsModalOpen(false)}
        disabledTools={aiSettings.disabled_mcp_tools}
        onSave={handleSaveDisabledTools}
      />
    </div>
  )
}
