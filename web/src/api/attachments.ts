import { apiDelete, apiFetch, apiGet } from './client'

export type AttachmentEntityType = 'project' | 'task' | 'activity' | 'note' | 'work_asset'

export interface Attachment {
  id: string
  entity_type: string
  entity_id: number
  original_name: string
  mime_type: string
  file_size: number
  previewable: boolean
  preview_url: string
  download_url: string
  public_url: string
  created_at: string
}

export const attachmentsApi = {
  list: (entityType: AttachmentEntityType, entityId: number, signal?: AbortSignal) =>
    apiGet<Attachment[]>(`/api/attachments?entity_type=${entityType}&entity_id=${entityId}`, signal),
  upload: (entityType: AttachmentEntityType, entityId: number, file: File) => {
    const formData = new FormData()
    formData.append('entity_type', entityType)
    formData.append('entity_id', String(entityId))
    formData.append('file', file)
    return apiFetch<Attachment>('/api/attachments', { method: 'POST', body: formData })
  },
  delete: (id: string) => apiDelete<{ ok: boolean }>(`/api/attachments/${id}`),
}
