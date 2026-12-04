'use client'

import { useEffect, useRef } from 'react'

import { formatHome } from '@/lib/money'
import { cn } from '@/lib/utils'

import { useTrip } from './trip-context'

const weekday = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short' }).format(
    new Date(`${date}T00:00:00Z`),
  )

const month = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short' }).format(
    new Date(`${date}T00:00:00Z`),
  )

export function DayStrip({
  selected,
  today,
  spentByDay,
  onSelect,
}: {
  selected: string
  today: string | null
  spentByDay: Record<string, number>
  onSelect: (date: string) => void
}) {
  const trip = useTrip()
  const selectedRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [selected])

  return (
    <nav aria-label="Trip days" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
      <ol className="flex gap-2 pb-1">
        {trip.days.map((day) => {
          const isSelected = day.date === selected
          const isToday = day.date === today
          const spent = spentByDay[day.date] ?? 0
          return (
            <li key={day.date}>
              <button
                ref={isSelected ? selectedRef : undefined}
                type="button"
                onClick={() => onSelect(day.date)}
                aria-current={isSelected ? 'date' : undefined}
                className={cn(
                  'relative flex w-[68px] flex-col items-center rounded-2xl border px-1 pt-2 pb-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
                  isSelected ? 'selected' : 'surface text-ink-soft hover:bg-white/10',
                )}
              >
                <span className="text-[11px] opacity-75">{weekday(day.date)}</span>
                <span className="font-display text-2xl leading-none font-bold">
                  {Number(day.date.slice(8))}
                </span>
                <span
                  className={cn(
                    'mt-1 text-[10px] leading-tight',
                    spent ? 'font-semibold' : 'opacity-60',
                  )}
                >
                  {spent ? formatHome(trip, spent) : month(day.date)}
                </span>
                {isToday ? (
                  <span
                    aria-label="Today"
                    className="absolute -top-1 right-2 size-2.5 rounded-full border-2 border-black bg-sea"
                  />
                ) : null}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
