import { describe, expect, it } from 'vitest'

import { thailandTrip, threeZoneTrip } from '../../../test/trips'
import { blankTrip } from './defaults'
import { tripSchema, type Trip } from './schema'

const withChanges = (changes: Partial<Trip>): unknown => ({ ...threeZoneTrip, ...changes })

describe('tripSchema', () => {
  it("parses the Thailand fixture with today's ids", () => {
    expect(thailandTrip.people.map((p) => p.id)).toEqual(['asha', 'ravi'])
    expect(thailandTrip.wallets.map((w) => w.id)).toEqual(['asha', 'ravi', 'reserve', 'card'])
    expect(thailandTrip.currencies.find((c) => c.code === 'THB')?.rateToHome).toBe(2.85)
    expect(thailandTrip.legs.map((l) => l.label)).toEqual(['TV 101', 'TV 102'])
    expect(thailandTrip.days[0].date).toBe('2026-11-22')
    expect(thailandTrip.days[thailandTrip.days.length - 1].date).toBe('2026-12-02')
    expect(thailandTrip.budget).toEqual({ low: 17_000, high: 20_000, currency: 'THB' })
  })

  it('parses the three-zone sample', () => {
    expect(new Set(threeZoneTrip.days.map((d) => d.timeZone)).size).toBe(3)
    expect(threeZoneTrip.people).toHaveLength(1)
    expect(threeZoneTrip.homeCurrency).not.toBe('INR')
  })

  it('rejects a wallet owned by an unknown person', () => {
    const wallets = threeZoneTrip.wallets.map((w, i) => (i === 0 ? { ...w, owner: 'ghost' } : w))
    expect(tripSchema.safeParse(withChanges({ wallets })).success).toBe(false)
  })

  it('rejects duplicate category ids', () => {
    const categories = [...threeZoneTrip.categories, threeZoneTrip.categories[0]]
    expect(tripSchema.safeParse(withChanges({ categories })).success).toBe(false)
  })

  it('rejects an unknown time zone', () => {
    expect(tripSchema.safeParse(withChanges({ homeTimeZone: 'Mars/Olympus' })).success).toBe(false)
  })

  it('rejects days out of order', () => {
    const days = [...threeZoneTrip.days].reverse()
    expect(tripSchema.safeParse(withChanges({ days })).success).toBe(false)
  })

  it('rejects a trip with no wallet to pay from', () => {
    expect(tripSchema.safeParse(withChanges({ wallets: [] })).success).toBe(false)
  })

  it('rejects a trip with no currency to log spends in', () => {
    const currencies = threeZoneTrip.currencies.map((c) => ({ ...c, entry: false }))
    expect(tripSchema.safeParse(withChanges({ currencies })).success).toBe(false)
  })

  it("rejects a wallet whose starting currency can't be logged", () => {
    const currencies = threeZoneTrip.currencies.map((c) =>
      c.code === 'GBP' ? { ...c, entry: false } : c,
    )
    const wallets = threeZoneTrip.wallets.map((w) =>
      w.id === 'card' ? { ...w, entryCurrency: undefined } : w,
    )
    expect(tripSchema.safeParse(withChanges({ currencies, wallets })).success).toBe(false)
  })

  it('rejects an empty opening balance (use null for no fixed pot)', () => {
    const wallets = threeZoneTrip.wallets.map((w, i) => (i === 0 ? { ...w, opening: 0 } : w))
    expect(tripSchema.safeParse(withChanges({ wallets })).success).toBe(false)
  })

  it('rejects a date that is not on the calendar', () => {
    const oneDay = (startDate: string) =>
      blankTrip({
        name: 'x',
        homeTimeZone: 'UTC',
        homeCurrency: 'GBP',
        travellerName: 'Sam',
        startDate,
      })
    expect(tripSchema.safeParse(oneDay('2026-03-01')).success).toBe(true)
    expect(tripSchema.safeParse(oneDay('2026-13-45')).success).toBe(false)
    expect(tripSchema.safeParse(oneDay('2026-02-30')).success).toBe(false)
  })

  it('accepts a country on a day, as a 2-letter code', () => {
    const days = threeZoneTrip.days.map((d, i) => (i === 0 ? { ...d, countryCode: 'GB' } : d))
    expect(tripSchema.safeParse(withChanges({ days })).success).toBe(true)
    const bad = threeZoneTrip.days.map((d, i) => (i === 0 ? { ...d, countryCode: 'gbr' } : d))
    expect(tripSchema.safeParse(withChanges({ days: bad })).success).toBe(false)
  })
})
