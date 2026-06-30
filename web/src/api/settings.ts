import { apiGet, apiPost, apiPut } from './client'

export interface AISettings {
  ardnotes_blog_webhook_url: string
  token_configured: boolean
  deepseek_configured: boolean
  masked_deepseek_key: string
  gemini_configured: boolean
  masked_gemini_key: string
  chatgpt_configured: boolean
  masked_chatgpt_key: string
  custom_configured: boolean
  masked_custom_key: string
  custom_api_url: string
  ai_capture_mode: string
  deepseek_model: string
}

export interface AISettingsIn {
  ardnotes_blog_webhook_url?: string
  bearer_token?: string
  deepseek_api_key?: string
  gemini_api_key?: string
  chatgpt_api_key?: string
  custom_api_url?: string
  custom_api_key?: string
  ai_capture_mode?: string
  clear_token?: boolean
  clear_deepseek_key?: boolean
  clear_gemini_key?: boolean
  clear_chatgpt_key?: boolean
  clear_custom_key?: boolean
}

export const settingsApi = {
  getAI(signal?: AbortSignal) {
    return apiGet<AISettings>('/api/ai/settings', signal)
  },
  updateAI(payload: AISettingsIn) {
    return apiPut<{ ok: boolean }>('/api/ai/settings', payload)
  },
  testAI() {
    return apiPost<{ ok: boolean; response: unknown }>('/api/ai/test', {})
  },
}
