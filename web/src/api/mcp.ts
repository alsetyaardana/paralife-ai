import { apiDelete, apiGet, apiPost } from './client'

export interface McpToken {
  id: number
  label: string
  created_at: string
  last_used_at: string | null
  revoked: boolean
}

export interface McpTokenCreated extends McpToken {
  token: string
}

export interface McpOAuthClient {
  client_id: string
  client_name: string
  connected_at: string | null
  last_active_at: string | null
}

export interface McpToolInfo {
  name: string
  description: string
}

export const mcpApi = {
  listTools(signal?: AbortSignal) {
    return apiGet<{ tools: McpToolInfo[] }>('/api/mcp/tools', signal)
  },
  listTokens(signal?: AbortSignal) {
    return apiGet<{ tokens: McpToken[] }>('/api/mcp/tokens', signal)
  },
  createToken(label: string) {
    return apiPost<McpTokenCreated>('/api/mcp/tokens', { label })
  },
  revokeToken(id: number) {
    return apiDelete<{ ok: boolean }>(`/api/mcp/tokens/${id}`)
  },
  listOAuthClients(signal?: AbortSignal) {
    return apiGet<{ clients: McpOAuthClient[] }>('/api/mcp/oauth-clients', signal)
  },
  disconnectOAuthClient(clientId: string) {
    return apiDelete<{ ok: boolean }>(`/api/mcp/oauth-clients/${clientId}`)
  },
}
