'use client'

import { useState } from 'react'

import { dateKeyIn, timeIn, zonedIso } from '@/lib/dates'
import { isValidTimeZone, type Leg, type Trip } from '@/lib/trip/schema'

import { minutesOf, removeAt, replaceAt, type UpdateTrip } from './edit-helpers'
import { EditorRow, EditorSection, SelectField, TextField, ZoneField } from './field'

const KINDS = [
  { value: 'flight', label: 'Flight' },
  { value: 'train', label: 'Train' },
  { value: 'bus', label: 'Bus' },
  { value: 'ferry', label: 'Ferry' },
  { value: 'other', label: 'Other' },
] as const

/** The wall-clock date and time of an instant in a zone, or blanks if it isn't valid yet. */
const wallClock = (iso: string, zone: string): { date: string; time: string } => {
  const instant = new Date(iso)
  if (Number.isNaN(instant.getTime())) return { date: '', time: '' }
  try {
    return { date: dateKeyIn(instant, zone), time: timeIn(instant, zone) }
  } catch (error: unknown) {
    console.warn('Could not show a journey time in its zone', error)
    return { date: '', time: '' }
  }
}

/** An end of a journey: date, time and the zone those are read in. */
function EndFields({
  prefix,
  iso,
  zone,
  onChange,
}: {
  prefix: 'Departs' | 'Arrives'
  iso: string
  zone: string
  onChange: (iso: string, zone: string) => void
}) {
  const clock = wallClock(iso, zone)
  // The zone box shows what's being typed; the journey only changes once it's a real zone.
  const [typed, setTyped] = useState(zone)
  const [shown, setShown] = useState(zone)
  if (shown !== zone) {
    setShown(zone)
    setTyped(zone)
  }
  const save = (date: string, time: string, nextZone: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || minutesOf(time) === null) return
    if (!isValidTimeZone(nextZone)) return
    onChange(zonedIso(date, time, nextZone), nextZone)
  }
  return (
    <div className="grid grid-cols-2 gap-3">
      <TextField
        label={`${prefix} on`}
        type="date"
        value={clock.date}
        onChange={(date) => save(date, clock.time || '12:00', zone)}
      />
      <TextField
        label={`${prefix} at`}
        type="time"
        value={clock.time}
        onChange={(time) => save(clock.date, time, zone)}
      />
      <ZoneField
        label={`${prefix}: time zone`}
        className="col-span-2"
        value={typed}
        onChange={(nextZone) => {
          setTyped(nextZone)
          save(clock.date, clock.time || '12:00', nextZone)
        }}
      />
    </div>
  )
}

export function LegsSection({ draft, update }: { draft: Trip; update: UpdateTrip }) {
  return (
    <EditorSection
      title="Journeys"
      description="Flights, trains and ferries that change your clock. The app switches time zone when each one lands."
      addLabel="Add a journey"
      onAdd={() =>
        update((t) => {
          // Fields may be half typed right now; start from values that can't fail.
          const first = t.days[0]
          const safe = (z: string) => (isValidTimeZone(z) ? z : 'UTC')
          const date = /^\d{4}-\d{2}-\d{2}$/.test(first.date)
            ? first.date
            : new Date().toISOString().slice(0, 10)
          const departZone = safe(t.homeTimeZone)
          const arriveZone = safe(first.timeZone)
          const leg: Leg = {
            kind: 'flight',
            label: 'Flight',
            from: 'Home',
            to: first.place || 'Destination',
            departAt: zonedIso(date, '09:00', departZone),
            departZone,
            arriveAt: zonedIso(date, '12:00', arriveZone),
            arriveZone,
          }
          return { ...t, legs: [...t.legs, leg] }
        })
      }
    >
      {draft.legs.map((leg, i) => {
        const set = (changes: Partial<Leg>) =>
          update((t) => ({ ...t, legs: replaceAt(t.legs, i, { ...leg, ...changes }) }))
        return (
          <EditorRow
            key={i}
            heading={leg.label || `Journey ${i + 1}`}
            onRemove={() => update((t) => ({ ...t, legs: removeAt(t.legs, i) }))}
          >
            <div className="grid grid-cols-2 gap-3">
              <SelectField
                label="Kind"
                value={leg.kind}
                options={KINDS}
                onChange={(kind) => set({ kind: kind as Leg['kind'] })}
              />
              <TextField
                label="Name"
                value={leg.label}
                placeholder="TV 101"
                onChange={(label) => set({ label })}
              />
              <TextField label="From" value={leg.from} onChange={(from) => set({ from })} />
              <TextField label="To" value={leg.to} onChange={(to) => set({ to })} />
            </div>
            <EndFields
              prefix="Departs"
              iso={leg.departAt}
              zone={leg.departZone}
              onChange={(departAt, departZone) => set({ departAt, departZone })}
            />
            <EndFields
              prefix="Arrives"
              iso={leg.arriveAt}
              zone={leg.arriveZone}
              onChange={(arriveAt, arriveZone) => set({ arriveAt, arriveZone })}
            />
            <TextField
              label="Note (optional)"
              value={leg.note ?? ''}
              onChange={(note) => set({ note: note === '' ? undefined : note })}
            />
          </EditorRow>
        )
      })}
    </EditorSection>
  )
}
