import { describe, expect, it } from 'vitest'

import { newTripId, normalizeEmail } from './identity'

describe('normalizeEmail', () => {
  it('treats Gmail addresses the way Google does', () => {
    expect(normalizeEmail('J.Doe+trip@GoogleMail.com')).toBe('jdoe@gmail.com')
    expect(normalizeEmail('jdoe@gmail.com')).toBe('jdoe@gmail.com')
  })

  it('only trims and lower-cases other addresses', () => {
    expect(normalizeEmail(' Sam@Example.org ')).toBe('sam@example.org')
    expect(normalizeEmail('s.am+x@example.org')).toBe('s.am+x@example.org')
  })
})

describe('newTripId', () => {
  it('is 21 URL-safe characters', () => {
    expect(newTripId()).toMatch(/^[A-Za-z0-9_-]{21}$/)
  })

  it('does not repeat', () => {
    const ids = new Set(Array.from({ length: 1000 }, newTripId))
    expect(ids.size).toBe(1000)
  })
})
