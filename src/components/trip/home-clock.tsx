'use client'

import { formatDayLabel, dateKeyIn, timeIn } from '@/lib/dates'
import { zoneAt, zoneLabel } from '@/lib/itinerary'

import { useTrip } from './trip-context'

/** Live home time while you're away (e.g. for calling home); hidden when you're home. */
export function HomeClock({ now }: { now: Date | null }) {
  const trip = useTrip()
  const home = trip.homeTimeZone
  const away = now !== null && zoneAt(trip, now) !== home
  return (
    <p className="text-xs font-medium text-muted-foreground" aria-live="off">
      {now && away ? (
        <>
          {zoneLabel(trip, home)}{' '}
          <time
            dateTime={now.toISOString()}
            className="font-display font-semibold text-foreground tabular-nums"
          >
            {timeIn(now, home)}
          </time>
          , {formatDayLabel(dateKeyIn(now, home))}
        </>
      ) : (
        <span aria-hidden>&nbsp;</span>
      )}
    </p>
  )
}
