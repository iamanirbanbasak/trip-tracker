import { describe, expect, it } from 'vitest'

import { formatCountdown, formatDateRange, zonedIso, zoneOffsetMinutes } from './dates'

const MIN = 60_000

describe('formatCountdown', () => {
  it('reads naturally at each scale', () => {
    expect(formatCountdown(30_000)).toBe('now')
    expect(formatCountdown(25 * MIN)).toBe('in 25 min')
    expect(formatCountdown(60 * MIN)).toBe('in 1 h')
    expect(formatCountdown(200 * MIN)).toBe('in 3 h 20 min')
    expect(formatCountdown(24 * 60 * MIN)).toBe('in 1 day')
    expect(formatCountdown((2 * 24 + 4) * 60 * MIN)).toBe('in 2 days 4 h')
  })
})

describe('zonedIso', () => {
  it('reads wall-clock times in fixed-offset zones', () => {
    expect(zonedIso('2026-11-23', '07:00', 'Asia/Bangkok')).toBe('2026-11-23T00:00:00.000Z')
    expect(zonedIso('2026-11-23', '02:55', 'Asia/Kolkata')).toBe('2026-11-22T21:25:00.000Z')
  })

  it('handles both sides of a daylight-saving change', () => {
    expect(zonedIso('2026-03-29', '00:30', 'Europe/London')).toBe('2026-03-29T00:30:00.000Z')
    expect(zonedIso('2026-03-29', '03:00', 'Europe/London')).toBe('2026-03-29T02:00:00.000Z')
  })

  it('moves a time inside the spring-forward gap to just after it', () => {
    expect(zonedIso('2026-03-29', '01:30', 'Europe/London')).toBe('2026-03-29T01:00:00.000Z')
  })
})

describe('zoneOffsetMinutes', () => {
  it('reports the offset in force at an instant', () => {
    expect(zoneOffsetMinutes(new Date('2026-07-01T00:00:00Z'), 'Europe/London')).toBe(60)
    expect(zoneOffsetMinutes(new Date('2026-01-01T00:00:00Z'), 'Asia/Kolkata')).toBe(330)
  })
})

describe('formatDateRange', () => {
  it('names a trip window compactly', () => {
    expect(formatDateRange('2026-11-22', '2026-12-02')).toBe('22 Nov–2 Dec 2026')
    expect(formatDateRange('2026-03-28', '2026-03-31')).toBe('28–31 Mar 2026')
    expect(formatDateRange('2026-12-30', '2027-01-02')).toBe('30 Dec 2026–2 Jan 2027')
  })
})
