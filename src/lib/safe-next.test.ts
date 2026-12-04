import { describe, expect, it } from 'vitest'

import { safeNext } from './safe-next'

describe('safeNext', () => {
  it('keeps same-site paths with their query', () => {
    expect(safeNext('/t/abc')).toBe('/t/abc')
    expect(safeNext('/t/abc?tab=summary')).toBe('/t/abc?tab=summary')
  })

  it('refuses anything that could leave the site', () => {
    const attempts = [
      '//evil.com',
      '/\\evil.com',
      '\\\\evil.com',
      'https://evil.com',
      '/\t/evil.com',
      'javascript:alert(1)',
      '/.//evil.com',
      '/a/..//evil.com',
      '/%2e//evil.com',
    ]
    for (const bad of attempts) {
      expect(safeNext(bad)).toBe('/')
    }
  })

  it('falls back home for missing or repeated values', () => {
    expect(safeNext(undefined)).toBe('/')
    expect(safeNext(['/a', '/b'])).toBe('/')
  })
})
