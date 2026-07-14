import { describe, it, expect } from 'vitest'
import { safeNextPath } from './safeRedirect'

describe('safeNextPath', () => {
  it('accepts internal /app paths', () => {
    expect(safeNextPath('/app/workspace/report')).toBe('/app/workspace/report')
  })

  it('falls back to /app when next is missing', () => {
    expect(safeNextPath(null)).toBe('/app')
    expect(safeNextPath(undefined)).toBe('/app')
    expect(safeNextPath('')).toBe('/app')
  })

  it('rejects absolute external URLs', () => {
    expect(safeNextPath('https://attacker.example')).toBe('/app')
  })

  it('rejects protocol-relative URLs', () => {
    expect(safeNextPath('//attacker.example')).toBe('/app')
  })

  it('rejects javascript: scheme', () => {
    expect(safeNextPath('javascript:alert(1)')).toBe('/app')
  })

  it('rejects data: scheme', () => {
    expect(safeNextPath('data:text/html,<script>alert(1)</script>')).toBe('/app')
  })

  it('rejects paths outside /app', () => {
    expect(safeNextPath('/login')).toBe('/app')
    expect(safeNextPath('/notes')).toBe('/app')
  })
})
