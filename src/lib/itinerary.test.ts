import { describe, expect, it } from 'vitest'

import { thailandTrip as trip, threeZoneTrip } from '../../test/trips'
import {
  currentItemIndex,
  countryOn,
  dayByDate,
  defaultDay,
  firstDay,
  itemInstant,
  itemZoneNote,
  lastDay,
  nextItem,
  resolveLocalTime,
  tripDates,
  zoneAt,
  zoneLabel,
} from './itinerary'

const day = (date: string) => {
  const found = dayByDate(trip, date)
  if (!found) throw new Error(`missing ${date}`)
  return found
}

describe('itinerary data', () => {
  it('covers 22 Nov to 2 Dec in order', () => {
    expect(tripDates(trip)).toEqual([
      '2026-11-22',
      '2026-11-23',
      '2026-11-24',
      '2026-11-25',
      '2026-11-26',
      '2026-11-27',
      '2026-11-28',
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
    ])
    expect(firstDay(trip)).toBe('2026-11-22')
    expect(lastDay(trip)).toBe('2026-12-02')
  })

  it('sorts every day by start time', () => {
    for (const d of trip.days) {
      const starts = d.items.map((item) => itemInstant(d, item).getTime())
      expect(starts).toEqual([...starts].sort((a, b) => a - b))
    }
  })
})

describe('currentItemIndex', () => {
  it('marks the Koh Larn ferry at 08:10 Bangkok time', () => {
    const now = new Date('2026-11-24T08:10:00+07:00')
    expect(day('2026-11-24').items[currentItemIndex(day('2026-11-24'), now)].label).toBe('08:00')
  })

  it('returns -1 before the first item and on other days', () => {
    expect(currentItemIndex(day('2026-11-24'), new Date('2026-11-24T06:00:00+07:00'))).toBe(-1)
    expect(currentItemIndex(day('2026-11-24'), new Date('2026-11-25T09:00:00+07:00'))).toBe(-1)
  })

  it('reads the 23 Nov departure in India time', () => {
    // 03:00 IST is 04:30 in Bangkok: the flight has left.
    const now = new Date('2026-11-23T03:00:00+05:30')
    expect(currentItemIndex(day('2026-11-23'), now)).toBe(0)
    // 02:00 IST is 03:30 in Bangkok, but still before the delayed 02:55 departure.
    expect(currentItemIndex(day('2026-11-23'), new Date('2026-11-23T02:00:00+05:30'))).toBe(-1)
  })
})

describe('defaultDay', () => {
  it('opens today during the trip and clamps outside it', () => {
    expect(defaultDay(trip, '2026-11-19')).toBe('2026-11-22')
    expect(defaultDay(trip, '2026-11-26')).toBe('2026-11-26')
    expect(defaultDay(trip, '2026-12-05')).toBe('2026-12-02')
  })
})

describe('zoneAt', () => {
  it('stays on India time until landing in Bangkok at 07:00', () => {
    expect(zoneAt(trip, '2026-11-22T19:00:00.000Z')).toBe('Asia/Kolkata')
    // 06:30 Thai time: still in the air.
    expect(zoneAt(trip, '2026-11-23T06:30:00+07:00')).toBe('Asia/Kolkata')
    expect(zoneAt(trip, '2026-11-23T07:00:00+07:00')).toBe('Asia/Bangkok')
  })

  it('goes back to India time after landing in Kolkata at 23:50 on 2 Dec', () => {
    expect(zoneAt(trip, '2026-11-30T05:30:00+07:00')).toBe('Asia/Bangkok')
    expect(zoneAt(trip, '2026-12-02T22:30:00+07:00')).toBe('Asia/Bangkok')
    expect(zoneAt(trip, '2026-12-02T23:50:00+05:30')).toBe('Asia/Kolkata')
  })

  it('switches zones at each landing in a three-zone trip', () => {
    // Eurostar arrives 12:20 UTC; EK 74 arrives 02:45 UTC on 31 Mar.
    expect(zoneAt(threeZoneTrip, '2026-03-29T12:19:00Z')).toBe('Europe/London')
    expect(zoneAt(threeZoneTrip, '2026-03-29T12:20:00Z')).toBe('Europe/Paris')
    expect(zoneAt(threeZoneTrip, '2026-03-31T02:44:00Z')).toBe('Europe/Paris')
    expect(zoneAt(threeZoneTrip, '2026-03-31T02:45:00Z')).toBe('Asia/Dubai')
    expect(zoneAt(threeZoneTrip, '2026-04-02T00:00:00Z')).toBe('Asia/Dubai')
  })

  it('stays on home time for a trip with no legs', () => {
    expect(zoneAt({ ...threeZoneTrip, legs: [] }, '2026-03-31T10:00:00Z')).toBe('Europe/London')
  })
})

describe('zoneLabel', () => {
  it('labels zones by their friendly name, else by city', () => {
    expect(zoneLabel(trip, 'Asia/Kolkata')).toBe('India')
    expect(zoneLabel(trip, 'Asia/Bangkok')).toBe('Thai')
    expect(zoneLabel(threeZoneTrip, 'Europe/Paris')).toBe('Paris')
    expect(zoneLabel(threeZoneTrip, 'America/New_York')).toBe('New York')
  })
})

describe('resolveLocalTime', () => {
  it('reads times in India before landing in Thailand', () => {
    expect(resolveLocalTime(trip, '2026-11-22', '21:00')).toEqual({
      iso: '2026-11-22T15:30:00.000Z',
      zone: 'Asia/Kolkata',
    })
    // At CCU waiting for the delayed 02:55 departure.
    expect(resolveLocalTime(trip, '2026-11-23', '02:30').zone).toBe('Asia/Kolkata')
  })

  it('reads times in Thailand once you have landed', () => {
    expect(resolveLocalTime(trip, '2026-11-23', '08:30')).toEqual({
      iso: '2026-11-23T01:30:00.000Z',
      zone: 'Asia/Bangkok',
    })
    expect(resolveLocalTime(trip, '2026-11-30', '09:00').zone).toBe('Asia/Bangkok')
    expect(resolveLocalTime(trip, '2026-12-02', '21:00').zone).toBe('Asia/Bangkok')
  })

  it('reads times in India again after landing in Kolkata', () => {
    expect(resolveLocalTime(trip, '2026-12-03', '09:00').zone).toBe('Asia/Kolkata')
  })
})

describe('nextItem', () => {
  it('points at leaving home before the trip starts', () => {
    const next = nextItem(trip, new Date('2026-11-19T12:00:00+05:30'))
    expect(next?.day.date).toBe('2026-11-22')
    expect(next?.item.label).toBe('~20:30')
  })

  it('crosses midnight to the next morning', () => {
    const next = nextItem(trip, new Date('2026-11-29T22:00:00+07:00'))
    expect(next?.day.date).toBe('2026-11-30')
    expect(next?.item.label).toBe('07:00')
  })

  it('points at the landing in Kolkata while flying home', () => {
    const next = nextItem(trip, new Date('2026-12-02T23:00:00+07:00'))
    expect(next?.item.label).toBe('23:50')
    expect(next?.item.timeZone).toBe('Asia/Kolkata')
  })

  it('returns null once you have landed in Kolkata', () => {
    expect(nextItem(trip, new Date('2026-12-03T00:00:00+05:30'))).toBeNull()
  })
})

describe('itemZoneNote', () => {
  it('marks home-time items on a trip abroad, as the old India time label did', () => {
    const departure = day('2026-11-23')
    expect(itemZoneNote(trip, departure, departure.items[0])).toBe('India time')
    expect(itemZoneNote(trip, departure, departure.items[1])).toBeNull()
    const leaving = day('2026-11-22')
    expect(itemZoneNote(trip, leaving, leaving.items[0])).toBe('India time')
  })

  it('marks an item whose zone differs from its day', () => {
    const travel = threeZoneTrip.days[1]
    expect(itemZoneNote(threeZoneTrip, travel, travel.items[2])).toBe('Paris time')
  })

  it('stays quiet on a trip that never leaves home', () => {
    const home = { ...threeZoneTrip, legs: [] }
    expect(itemZoneNote(home, home.days[0], home.days[0].items[0])).toBeNull()
  })
})

describe('countryOn', () => {
  it("uses the day's own country, else the trip's first", () => {
    const days = threeZoneTrip.days.map((d, i) => (i === 3 ? { ...d, countryCode: 'AE' } : d))
    const trip = { ...threeZoneTrip, days }
    expect(countryOn(trip, '2026-03-31')).toBe('AE')
    expect(countryOn(trip, '2026-03-28')).toBe('GB')
    expect(countryOn({ ...trip, countryCodes: [] }, '2026-03-28')).toBeUndefined()
  })
})
