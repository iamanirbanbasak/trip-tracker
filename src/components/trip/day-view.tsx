'use client'

import { MapPin } from 'lucide-react'

import { formatDayLabel } from '@/lib/dates'
import { currentItemIndex, dayByDate, itemZoneNote } from '@/lib/itinerary'
import { cn } from '@/lib/utils'

import { NextUpCard } from './next-up-card'
import { StayCard } from './stay-card'
import { useTrip } from './trip-context'

export function DayView({
  date,
  now,
  onJumpToDay,
}: {
  date: string
  now: Date | null
  onJumpToDay: (date: string) => void
}) {
  const trip = useTrip()
  const day = dayByDate(trip, date)
  if (!day) return null
  const nowIndex = now ? currentItemIndex(day, now) : -1

  return (
    <div className="space-y-6">
      {now ? <NextUpCard now={now} selectedDay={day.date} onJump={onJumpToDay} /> : null}

      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">{formatDayLabel(day.date)}</p>
        <h2 className="font-display text-[28px] leading-[1.1] font-bold text-balance">
          {day.title}
        </h2>
        <p className="inline-flex items-center gap-1.5 text-sm text-ink-soft">
          <MapPin className="size-4" aria-hidden />
          {day.place}
        </p>
      </header>

      <section aria-labelledby="plan-heading">
        <h3 id="plan-heading" className="sr-only">
          Plan for the day
        </h3>
        <ol className="relative">
          {day.items.map((item, i) => {
            const isNow = i === nowIndex
            const isPast = nowIndex >= 0 && i < nowIndex
            const zoneNote = itemZoneNote(trip, day, item)
            return (
              <li key={`${item.label}-${i}`} className="relative grid grid-cols-[76px_1fr] gap-3">
                <span
                  className={cn(
                    'pt-3 text-right font-display text-sm font-semibold tabular-nums',
                    isNow ? 'text-foreground' : 'text-ink-soft',
                    isPast && 'opacity-55',
                  )}
                >
                  {item.label}
                  {zoneNote ? (
                    <span className="block text-[10px] font-normal text-muted-foreground">
                      {zoneNote}
                    </span>
                  ) : null}
                </span>
                <div className="relative border-l border-white/15 pb-1 pl-4">
                  <span
                    aria-hidden
                    className={cn(
                      'absolute top-[18px] -left-[6.5px] size-3 rounded-full border-2 border-black',
                      isNow ? 'bg-sea ring-4 ring-sea/20' : 'bg-white/25',
                    )}
                  />
                  <div
                    className={cn(
                      'rounded-xl px-3 py-2.5 text-[15px] leading-snug',
                      isNow && 'highlight',
                      isPast && 'text-muted-foreground',
                    )}
                  >
                    {isNow ? (
                      <span className="mb-0.5 block text-xs font-semibold text-sea">
                        Happening now
                      </span>
                    ) : null}
                    {item.text}
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
      </section>

      <StayCard date={day.date} />
    </div>
  )
}
