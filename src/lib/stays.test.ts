import { describe, expect, it } from 'vitest'

import { thailandTrip as trip, threeZoneTrip } from '../../test/trips'
import { mapsUrl, overnightLeg, stayCheckingOut, stayForNight } from './stays'

describe('stays', () => {
  it('covers every night from 23 Nov to 1 Dec exactly once', () => {
    const nights = trip.stays.flatMap((s) => s.nights).sort()
    expect(nights).toEqual([
      '2026-11-23',
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
    ])
  })

  it('checks out the morning after the last night', () => {
    for (const stay of trip.stays) {
      const last = new Date(`${stay.nights[stay.nights.length - 1]}T00:00:00Z`)
      last.setUTCDate(last.getUTCDate() + 1)
      expect(stay.checkOutDate).toBe(last.toISOString().slice(0, 10))
    }
  })

  it('finds tonight and this morning’s check-out on a moving day', () => {
    expect(stayForNight(trip, '2026-11-26')?.name).toBe('Seaside Lodge')
    expect(stayCheckingOut(trip, '2026-11-26')?.name).toBe('Palm Court Hotel')
    expect(stayForNight(trip, '2026-11-30')?.name).toBe('Lotus Garden Hostel')
    expect(stayForNight(trip, '2026-12-02')).toBeUndefined()
    expect(stayCheckingOut(trip, '2026-12-02')?.name).toBe('Lotus Garden Hostel')
  })

  it('builds an encoded Google Maps search link', () => {
    expect(mapsUrl(trip.stays[2])).toContain('12%20Example%20Road')
  })
})

describe('overnightLeg', () => {
  it('finds the flight you sleep on', () => {
    expect(overnightLeg(trip, '2026-11-22')?.label).toBe('TV 101')
    expect(overnightLeg(trip, '2026-12-02')?.label).toBe('TV 102')
  })

  it('is undefined on a night in a hotel', () => {
    expect(overnightLeg(trip, '2026-11-24')).toBeUndefined()
  })

  it('finds a night flight in another trip', () => {
    expect(overnightLeg(threeZoneTrip, '2026-03-30')?.label).toBe('EK 74')
    expect(overnightLeg(threeZoneTrip, '2026-03-29')).toBeUndefined()
  })
})
