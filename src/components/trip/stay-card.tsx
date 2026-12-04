'use client'

import {
  BedDouble,
  Bus,
  LogOut,
  MapPin,
  Phone,
  Plane,
  Route,
  Ship,
  TrainFront,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { formatDayLabel, timeIn } from '@/lib/dates'
import { zoneLabel } from '@/lib/itinerary'
import { mapsUrl, overnightLeg, stayCheckingOut, stayForNight } from '@/lib/stays'
import type { Leg, Trip } from '@/lib/trip/schema'

import { useTrip } from './trip-context'

const LEG_ICONS: Record<Leg['kind'], LucideIcon> = {
  flight: Plane,
  train: TrainFront,
  bus: Bus,
  ferry: Ship,
  other: Route,
}

const endpoint = (trip: Trip, place: string, at: string, zone: string) =>
  `${place} ${timeIn(at, zone)} ${zoneLabel(trip, zone)} time`

function OvernightLeg({ leg }: { leg: Leg }) {
  const trip = useTrip()
  const Icon = LEG_ICONS[leg.kind]
  return (
    <div>
      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
        Tonight
      </p>
      <p className="mt-1 font-display text-lg font-bold">
        Overnight {leg.kind}, {leg.label}
      </p>
      <p className="text-sm text-ink-soft">
        {endpoint(trip, leg.from, leg.departAt, leg.departZone)} →{' '}
        {endpoint(trip, leg.to, leg.arriveAt, leg.arriveZone)}
        {leg.note ? ` (${leg.note})` : ''}
      </p>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  )
}

export function StayCard({ date }: { date: string }) {
  const trip = useTrip()
  const tonight = stayForNight(trip, date)
  const leaving = stayCheckingOut(trip, date)
  const leg = overnightLeg(trip, date)

  if (!tonight && !leaving && !leg) return null

  return (
    <section aria-label="Tonight" className="surface space-y-3 rounded-2xl p-4">
      {leaving && leaving.id !== tonight?.id ? (
        <p className="flex items-center gap-2 text-sm">
          <LogOut className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>
            Check out of <strong className="font-semibold">{leaving.name}</strong> by{' '}
            {leaving.checkOut}
          </span>
        </p>
      ) : null}

      {tonight ? (
        <>
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <BedDouble className="size-3.5" aria-hidden />
              Tonight, night {tonight.nights.indexOf(date) + 1} of {tonight.nights.length}
            </p>
            <p className="mt-1 font-display text-lg leading-tight font-bold">{tonight.name}</p>
            <p className="text-sm text-ink-soft">{tonight.area}</p>
          </div>

          <dl className="space-y-1.5">
            {tonight.nights[0] === date ? <Row label="Check in">from {tonight.checkIn}</Row> : null}
            <Row label="Check out">
              {formatDayLabel(tonight.checkOutDate)}, by {tonight.checkOut}
            </Row>
            <Row label="Room">{tonight.room}</Row>
          </dl>

          <p className="text-sm text-ink-soft">{tonight.perks}</p>

          <p className="flex gap-2 rounded-xl bg-white/5 p-3 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-chart-4" aria-hidden />
            <span>{tonight.watchOut}</span>
          </p>

          <div className="flex gap-2">
            <Button asChild variant="outline" className="h-11 flex-1 rounded-xl">
              <a href={mapsUrl(tonight)} target="_blank" rel="noopener noreferrer">
                <MapPin /> Open in Maps
              </a>
            </Button>
            {tonight.phone ? (
              <Button asChild variant="outline" className="h-11 flex-1 rounded-xl">
                <a href={`tel:${tonight.phone}`}>
                  <Phone /> Call hotel
                </a>
              </Button>
            ) : null}
          </div>
        </>
      ) : null}

      {leg ? <OvernightLeg leg={leg} /> : null}
    </section>
  )
}
