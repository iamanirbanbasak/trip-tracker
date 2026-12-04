'use client'

import { ChevronRight, Clock } from 'lucide-react'

import { formatCountdown, formatDayLabel, timeIn } from '@/lib/dates'
import { itemZoneNote, nextItem } from '@/lib/itinerary'

import { useTrip } from './trip-context'

/** Labels like `Evening` or `~11:00` are approximate; say so in the countdown. */
const isApproximate = (label: string): boolean => !/^\d{2}:\d{2}/.test(label)

/** Labels such as `Evening` carry no clock time; `~11:00` and `09:00–14:30` do. */
const hasClock = (label: string): boolean => /\d{2}:\d{2}/.test(label)

/** `In 3 h 20 min` or `In about 3 h 20 min`; `Starting now` under a minute. */
const headline = (countdown: string, approx: boolean): string => {
  if (countdown === 'now') return 'Starting now'
  const rest = countdown.replace(/^in /, '')
  return approx ? `In about ${rest}` : `In ${rest}`
}

export function NextUpCard({
  now,
  selectedDay,
  onJump,
}: {
  now: Date
  selectedDay: string
  onJump: (date: string) => void
}) {
  const trip = useTrip()
  const next = nextItem(trip, now)
  if (!next) return null

  const zone = next.item.timeZone ?? next.day.timeZone
  const approx = isApproximate(next.item.label)
  const clock = timeIn(next.at, zone)
  const onAnotherDay = next.day.date !== selectedDay
  const zoneNote = itemZoneNote(trip, next.day, next.item)

  const body = (
    <>
      <span className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sea">
          <Clock className="size-3.5" aria-hidden />
          Next up
        </span>
        <span className="text-xs text-muted-foreground">
          {formatDayLabel(next.day.date)},{' '}
          {hasClock(next.item.label) ? next.item.label : `${next.item.label} (~${clock})`}
          {zoneNote ? ` ${zoneNote}` : ''}
        </span>
      </span>
      <span className="mt-1 block font-display text-2xl leading-tight font-bold">
        {headline(formatCountdown(next.at.getTime() - now.getTime()), approx)}
      </span>
      <span className="mt-1 flex items-end justify-between gap-3">
        <span className="text-[15px] leading-snug text-ink-soft">{next.item.text}</span>
        {onAnotherDay ? (
          <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        ) : null}
      </span>
    </>
  )

  if (!onAnotherDay) {
    return <section className="surface rounded-2xl p-4">{body}</section>
  }
  return (
    <button
      type="button"
      onClick={() => onJump(next.day.date)}
      className="surface block w-full rounded-2xl p-4 text-left transition-colors hover:bg-white/5 focus-visible:outline-2"
      aria-label={`Next up ${formatCountdown(next.at.getTime() - now.getTime())}: ${next.item.text}. Show ${formatDayLabel(next.day.date)}`}
    >
      {body}
    </button>
  )
}
