import { readFileSync, existsSync } from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'

const indexHtml = readFileSync(path.resolve(__dirname, '../index.html'), 'utf-8')

describe('favicon', () => {
  it('references the new favicon.svg', () => {
    expect(indexHtml).toContain('/favicon.svg')
  })

  it('keeps ico/png fallbacks for browsers without SVG favicon support', () => {
    expect(indexHtml).toContain('/favicon.ico')
    expect(indexHtml).toContain('/favicon-32x32.png')
    expect(indexHtml).toContain('/favicon-16x16.png')
  })

  it('does not reference a stale/removed favicon asset', () => {
    expect(indexHtml).not.toMatch(/favicon-(?!16x16|32x32|48x48)[\w-]*\.(png|ico|svg)/)
  })

  it('ships the actual favicon asset files referenced by index.html', () => {
    expect(existsSync(path.resolve(__dirname, '../public/favicon.svg'))).toBe(true)
    expect(existsSync(path.resolve(__dirname, '../public/favicon.ico'))).toBe(true)
    expect(existsSync(path.resolve(__dirname, '../public/favicon-32x32.png'))).toBe(true)
    expect(existsSync(path.resolve(__dirname, '../public/favicon-16x16.png'))).toBe(true)
  })
})
