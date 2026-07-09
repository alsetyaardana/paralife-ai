import { describe, it, expect, vi, beforeEach } from 'vitest'
import { financeAccounts, financeTransactions, financeCategories, financeSummary, financeImport } from './finance'

// Mock client module
vi.mock('./client', () => ({
  apiGet: vi.fn(),
  apiFetch: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiDelete: vi.fn(),
}))

import * as client from './client'

describe('financeAccounts', () => {
  beforeEach(() => vi.clearAllMocks())

  it('list calls correct URL', async () => {
    vi.mocked(client.apiGet).mockResolvedValue([])
    await financeAccounts.list()
    expect(client.apiGet).toHaveBeenCalledWith('/api/ardfinance/accounts/', undefined)
  })

  it('get calls URL with id', async () => {
    vi.mocked(client.apiGet).mockResolvedValue({} as unknown)
    await financeAccounts.get(42)
    expect(client.apiGet).toHaveBeenCalledWith('/api/ardfinance/accounts/42/', undefined)
  })

  it('create posts payload', async () => {
    vi.mocked(client.apiPost).mockResolvedValue({} as unknown)
    await financeAccounts.create({ name: 'BCA', account_type: 'bank' })
    expect(client.apiPost).toHaveBeenCalledWith(
      '/api/ardfinance/accounts/',
      { name: 'BCA', account_type: 'bank' },
    )
  })

  it('archive calls DELETE', async () => {
    vi.mocked(client.apiDelete).mockResolvedValue({ detail: 'ok' })
    await financeAccounts.archive(7)
    expect(client.apiDelete).toHaveBeenCalledWith('/api/ardfinance/accounts/7/')
  })
})

describe('financeTransactions', () => {
  beforeEach(() => vi.clearAllMocks())

  it('list with no filters calls base URL', async () => {
    vi.mocked(client.apiGet).mockResolvedValue({ items: [], total: 0, page: 1, page_size: 20, total_pages: 1 })
    await financeTransactions.list({})
    expect(client.apiGet).toHaveBeenCalledWith('/api/ardfinance/transactions/', undefined)
  })

  it('list with filters appends query string', async () => {
    vi.mocked(client.apiGet).mockResolvedValue({ items: [], total: 0, page: 1, page_size: 20, total_pages: 1 })
    await financeTransactions.list({ direction: 'income', page: 2, page_size: 20 })
    const url = vi.mocked(client.apiGet).mock.calls[0][0] as string
    expect(url).toContain('direction=income')
    expect(url).toContain('page=2')
  })

  it('delete calls DELETE with id', async () => {
    vi.mocked(client.apiDelete).mockResolvedValue({ detail: 'ok' })
    await financeTransactions.delete(99)
    expect(client.apiDelete).toHaveBeenCalledWith('/api/ardfinance/transactions/99/')
  })
})

describe('financeSummary', () => {
  beforeEach(() => vi.clearAllMocks())

  it('get builds URL with month', async () => {
    vi.mocked(client.apiGet).mockResolvedValue({} as unknown)
    await financeSummary.get('2026-06')
    const url = vi.mocked(client.apiGet).mock.calls[0][0] as string
    expect(url).toContain('month=2026-06')
  })

  it('get includes account_id when provided', async () => {
    vi.mocked(client.apiGet).mockResolvedValue({} as unknown)
    await financeSummary.get('2026-06', 3)
    const url = vi.mocked(client.apiGet).mock.calls[0][0] as string
    expect(url).toContain('account_id=3')
  })
})

describe('financeCategories', () => {
  beforeEach(() => vi.clearAllMocks())

  it('list without direction uses base URL', async () => {
    vi.mocked(client.apiGet).mockResolvedValue([])
    await financeCategories.list()
    expect(client.apiGet).toHaveBeenCalledWith('/api/ardfinance/categories/', undefined)
  })

  it('list with direction appends param', async () => {
    vi.mocked(client.apiGet).mockResolvedValue([])
    await financeCategories.list('expense')
    expect(client.apiGet).toHaveBeenCalledWith(
      '/api/ardfinance/categories/?direction=expense',
      undefined,
    )
  })
})

describe('financeImport', () => {
  beforeEach(() => vi.clearAllMocks())

  it('previewFile posts FormData through apiFetch so CSRF header is applied', async () => {
    vi.mocked(client.apiFetch).mockResolvedValue({ rows: [], duplicate_count: 0, cashflow_count: 0, new_category_count: 0 })
    const file = new File(['x'], 'finance.xlsx')

    await financeImport.previewFile(file, 3)

    expect(client.apiFetch).toHaveBeenCalledWith(
      '/api/ardfinance/import/preview/',
      expect.objectContaining({
        method: 'POST',
        body: expect.any(FormData),
      }),
    )
    const body = vi.mocked(client.apiFetch).mock.calls[0][1]?.body as FormData
    expect(body.get('file')).toBe(file)
    expect(body.get('account_id')).toBe('3')
  })
})
