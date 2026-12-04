import { minutesToTime, zonedIso } from './dates'
import type { PlanItem, Trip, TripDay } from './trip/schema'

export const tripDates = (trip: Trip): string[] => trip.days.map((d) => d.date)

export const firstDay = (trip: Trip): string => trip.days[0].date

export const lastDay = (trip: Trip): string => trip.days[trip.days.length - 1].date

export const dayByDate = (trip: Trip, date: string): TripDay | undefined =>
  trip.days.find((d) => d.date === date)

/** The absolute instant a plan item starts. */
export const itemInstant = (day: TripDay, item: PlanItem): Date =>
  new Date(zonedIso(day.date, minutesToTime(item.at), item.timeZone ?? day.timeZone))

/**
 * Index of the item happening now (the last one that has started), or -1 when
 * `now` falls before the day's first item or after the following day begins.
 */
export const currentItemIndex = (day: TripDay, now: Date): number => {
  const dayEnd = new Date(zonedIso(day.date, '23:59', day.timeZone)).getTime() + 60_000
  if (now.getTime() >= dayEnd) return -1
  let index = -1
  day.items.forEach((item, i) => {
    if (itemInstant(day, item).getTime() <= now.getTime()) index = i
  })
  return index
}

export interface UpcomingItem {
  day: TripDay
  item: PlanItem
  at: Date
}

/**
 * The first plan item that starts after `now`, looking across days, so late at
 * night it already points at the next morning's first item. Null once the trip is over.
 */
export const nextItem = (trip: Trip, now: Date): UpcomingItem | null => {
  for (const day of trip.days) {
    for (const item of day.items) {
      const at = itemInstant(day, item)
      if (at.getTime() > now.getTime()) return { day, item, at }
    }
  }
  return null
}

/**
 * The clock you are living by at that instant: home time until the first leg
 * lands, then the arrival zone of the latest leg that has landed.
 */
export const zoneAt = (trip: Trip, instant: Date | string): string => {
  const t = new Date(instant).getTime()
  let zone = trip.homeTimeZone
  let latest = -Infinity
  for (const leg of trip.legs) {
    const arrived = new Date(leg.arriveAt).getTime()
    if (arrived <= t && arrived >= latest) {
      latest = arrived
      zone = leg.arriveZone
    }
  }
  return zone
}

/** "India", "Thai", or the zone's city ("Paris", "New York") when the trip doesn't name it. */
export const zoneLabel = (trip: Trip, zone: string): string =>
  trip.zoneNames[zone] ?? (zone.split('/').pop() ?? zone).replaceAll('_', ' ')

/**
 * Turn a typed day + time into an instant, reading the time on whichever clock
 * you were on then (before take-off it is home time, after landing the destination's).
 * Destination zones are tried before home; the day's own zone is the fallback.
 */
export const resolveLocalTime = (
  trip: Trip,
  date: string,
  time: string,
): { iso: string; zone: string } => {
  const destinations = trip.legs
    .map((leg) => leg.arriveZone)
    .filter((zone) => zone !== trip.homeTimeZone)
  const zones = [...new Set([...destinations, trip.homeTimeZone])]
  for (const zone of zones) {
    const iso = zonedIso(date, time, zone)
    if (zoneAt(trip, iso) === zone) return { iso, zone }
  }
  const fallback = dayByDate(trip, date)?.timeZone ?? trip.homeTimeZone
  return { iso: zonedIso(date, time, fallback), zone: fallback }
}

/** The trip day to open by default: today, clamped to the trip window. */
export const defaultDay = (trip: Trip, todayKey: string): string => {
  if (todayKey < firstDay(trip)) return firstDay(trip)
  if (todayKey > lastDay(trip)) return lastDay(trip)
  return todayKey
}

/**
 * A "<zone> time" note for a plan item when its clock needs pointing out: it
 * runs on a different zone from its day, or on home time during a trip abroad.
 */
export const itemZoneNote = (trip: Trip, day: TripDay, item: PlanItem): string | null => {
  const zone = item.timeZone ?? day.timeZone
  const differsFromDay = item.timeZone !== undefined && item.timeZone !== day.timeZone
  const homeWhileAbroad = zone === trip.homeTimeZone && trip.legs.length > 0
  return differsFromDay || homeWhileAbroad ? `${zoneLabel(trip, zone)} time` : null
}

/** The country you're in on `date`: the day's own, else the trip's first; for Nearby. */
export const countryOn = (trip: Trip, date: string): string | undefined =>
  dayByDate(trip, date)?.countryCode ?? trip.countryCodes[0]
