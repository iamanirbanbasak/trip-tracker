import { describe, expect, it } from 'vitest'

import { thailandTrip, threeZoneTrip } from '../../../test/trips'
import { tripProblems } from './problems'

describe('tripProblems', () => {
  it('has nothing to say about a valid trip', () => {
    expect(tripProblems(thailandTrip)).toEqual([])
  })

  it('names the section, the row and the field', () => {
    const days = threeZoneTrip.days.map((d, i) => (i === 1 ? { ...d, date: '1 Dec' } : d))
    expect(tripProblems({ ...threeZoneTrip, days })).toContain(
      'Day 2: date — Use a real date written YYYY-MM-DD',
    )
  })

  it('points at a plan item inside a day', () => {
    const days = threeZoneTrip.days.map((d, i) =>
      i === 0 ? { ...d, items: d.items.map((it, j) => (j === 1 ? { ...it, text: '' } : it)) } : d,
    )
    expect(tripProblems({ ...threeZoneTrip, days })[0]).toMatch(/^Day 1, item 2: what happens — /)
  })

  it('reports trip-level fields by name', () => {
    expect(tripProblems({ ...threeZoneTrip, name: '' })[0]).toMatch(/^Trip name — /)
  })

  it('reports cross-field rules even while other fields are wrong', () => {
    const currencies = [...threeZoneTrip.currencies, threeZoneTrip.currencies[1]]
    const problems = tripProblems({ ...threeZoneTrip, name: '', currencies })
    expect(problems).toContain('Trip name — can’t be empty')
    expect(problems.some((p) => p.includes('EUR is listed twice'))).toBe(true)
  })

  it('speaks in field labels and plain words', () => {
    const currencies = threeZoneTrip.currencies.map((c, i) =>
      i === 1 ? { ...c, rateToHome: Number.NaN } : c,
    )
    expect(tripProblems({ ...threeZoneTrip, currencies })).toContain(
      'Currency 2: rate — enter a number',
    )
    const budget = { low: -1, high: 10, currency: 'GBP' }
    expect(tripProblems({ ...threeZoneTrip, budget })[0]).toMatch(/^Budget: low — /)
  })
})
