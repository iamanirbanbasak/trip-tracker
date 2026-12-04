import { zonedIso } from './dates'
import { dayByDate } from './itinerary'
import type { Leg, Stay, Trip } from './trip/schema'

/** Where you sleep on the night of `date`, if anywhere. */
export const stayForNight = (trip: Trip, date: string): Stay | undefined =>
  trip.stays.find((s) => s.nights.includes(date))

/** A stay you check out of on `date` (for the morning reminder). */
export const stayCheckingOut = (trip: Trip, date: string): Stay | undefined =>
  trip.stays.find((s) => s.checkOutDate === date)

export const mapsUrl = (stay: Stay): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stay.address)}`

const nextDate = (date: string): string => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/**
 * The leg you spend the night of `date` on: one in motion at some point
 * between 22:00 that evening and 06:00 next morning (in the day's zone), on a
 * night with no stay booked.
 */
export const overnightLeg = (trip: Trip, date: string): Leg | undefined => {
  if (stayForNight(trip, date)) return undefined
  const zone = dayByDate(trip, date)?.timeZone ?? trip.homeTimeZone
  const nightStart = new Date(zonedIso(date, '22:00', zone)).getTime()
  const nightEnd = new Date(zonedIso(nextDate(date), '06:00', zone)).getTime()
  return trip.legs.find((leg) => {
    const departs = new Date(leg.departAt).getTime()
    const arrives = new Date(leg.arriveAt).getTime()
    return departs < nightEnd && arrives > nightStart
  })
}
