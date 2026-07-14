import { describe, expect, it } from 'vitest'
import { parseSearchQuery, serializeSearchQuery, DEFAULT_SEARCH_QUERY } from './searchQuery'

describe('searchQuery', () => {
  it('defaults to include_completed and include_archived both true with no params', () => {
    const q = parseSearchQuery(new URLSearchParams(''))
    expect(q.includeCompleted).toBe(true)
    expect(q.includeArchived).toBe(true)
  })

  it('parses include_completed=false and include_archived=false explicitly', () => {
    const q = parseSearchQuery(new URLSearchParams('include_completed=false&include_archived=false'))
    expect(q.includeCompleted).toBe(false)
    expect(q.includeArchived).toBe(false)
  })

  it('falls back to the safe default for garbage boolean values', () => {
    const q = parseSearchQuery(new URLSearchParams('include_completed=bogus&include_archived=nonsense'))
    expect(q.includeCompleted).toBe(true)
    expect(q.includeArchived).toBe(true)
  })

  it('falls back to an unfiltered item_type for an invalid value', () => {
    const q = parseSearchQuery(new URLSearchParams('item_type=bogus'))
    expect(q.itemType).toBe('')
  })

  it('falls back to page 1 for an invalid page value', () => {
    const q = parseSearchQuery(new URLSearchParams('page=-5'))
    expect(q.page).toBe(1)
  })

  it('serializes only non-default flags, keeping a bare ?q= URL meaning "search everything"', () => {
    const params = serializeSearchQuery({ ...DEFAULT_SEARCH_QUERY, q: 'deck' })
    expect(params.get('include_completed')).toBeNull()
    expect(params.get('include_archived')).toBeNull()
    expect(params.get('q')).toBe('deck')
  })

  it('serializes include_completed=false and include_archived=false when turned off', () => {
    const params = serializeSearchQuery({ ...DEFAULT_SEARCH_QUERY, q: 'deck', includeCompleted: false, includeArchived: false })
    expect(params.get('include_completed')).toBe('false')
    expect(params.get('include_archived')).toBe('false')
  })

  it('round-trips through parse/serialize', () => {
    const original = { q: 'deck', itemType: 'task', includeCompleted: false, includeArchived: true, page: 3 }
    const parsed = parseSearchQuery(serializeSearchQuery(original))
    expect(parsed).toEqual(original)
  })
})
