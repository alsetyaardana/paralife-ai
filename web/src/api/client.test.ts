import { describe, expect, it, vi, afterEach } from 'vitest'
import { ApiError, apiFetch } from './client'

describe('apiFetch error formatting', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('formats FastAPI validation detail arrays without [object Object]', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 422,
      json: async () => ({
        detail: [
          { msg: 'Jam selesai harus setelah jam mulai', loc: ['body', 'timebox_end'] },
        ],
      }),
    } as Response)

    await expect(apiFetch('/api/activities', { method: 'POST', body: {} as BodyInit }))
      .rejects.toMatchObject({
        name: 'ApiError',
        status: 422,
        message: 'Jam selesai harus setelah jam mulai',
      } satisfies Partial<ApiError>)
  })
})
