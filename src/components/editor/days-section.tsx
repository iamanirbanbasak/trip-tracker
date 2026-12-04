'use client'

import { minutesToTime } from '@/lib/dates'
import type { PlanItem, Trip, TripDay } from '@/lib/trip/schema'

import { minutesOf, nextDate, removeAt, replaceAt, type UpdateTrip } from './edit-helpers'
import { EditorRow, EditorSection, TextField, ZoneField } from './field'

function ItemFields({
  item,
  onChange,
  onRemove,
  index,
}: {
  item: PlanItem
  onChange: (item: PlanItem) => void
  onRemove: () => void
  index: number
}) {
  const time = minutesToTime(item.at)
  return (
    <EditorRow heading={`Item ${index + 1}`} onRemove={onRemove}>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Time"
          type="time"
          value={time}
          onChange={(raw) => {
            const at = minutesOf(raw)
            if (at === null) return
            // A label that was just the time follows the time; "Evening" stays put.
            onChange({ ...item, at, label: item.label === time ? raw : item.label })
          }}
        />
        <TextField
          label="Shown as"
          value={item.label}
          placeholder="08:30, Evening…"
          onChange={(label) => onChange({ ...item, label })}
        />
      </div>
      <TextField
        label="What happens"
        value={item.text}
        onChange={(text) => onChange({ ...item, text })}
      />
    </EditorRow>
  )
}

function DayFields({
  day,
  index,
  onChange,
  onRemove,
}: {
  day: TripDay
  index: number
  onChange: (day: TripDay) => void
  onRemove?: () => void
}) {
  return (
    <EditorRow heading={`Day ${index + 1}`} onRemove={onRemove}>
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label="Date"
          type="date"
          value={day.date}
          onChange={(date) => onChange({ ...day, date })}
        />
        <ZoneField
          label="Time zone"
          value={day.timeZone}
          onChange={(timeZone) => onChange({ ...day, timeZone })}
        />
      </div>
      <TextField
        label="Title"
        value={day.title}
        onChange={(title) => onChange({ ...day, title })}
      />
      <TextField
        label="Place"
        value={day.place}
        onChange={(place) => onChange({ ...day, place })}
      />
      <TextField
        label="Country (2-letter code, for Nearby)"
        value={day.countryCode ?? ''}
        placeholder="TH"
        onChange={(raw) => {
          const countryCode = raw.trim().toUpperCase().slice(0, 2)
          onChange({ ...day, countryCode: countryCode === '' ? undefined : countryCode })
        }}
      />
      <div className="space-y-3">
        {day.items.map((item, i) => (
          <ItemFields
            key={i}
            item={item}
            index={i}
            onChange={(next) =>
              onChange({
                ...day,
                items: replaceAt(day.items, i, next),
              })
            }
            onRemove={() => onChange({ ...day, items: removeAt(day.items, i) })}
          />
        ))}
        <button
          type="button"
          onClick={() => {
            const last = day.items[day.items.length - 1]
            const at = Math.min(1439, last ? last.at + 60 : 9 * 60)
            const label = minutesToTime(at)
            onChange({ ...day, items: [...day.items, { label, at, text: 'Plan' }] })
          }}
          className="min-h-11 w-full rounded-xl border border-dashed border-white/15 text-sm"
        >
          Add to the plan
        </button>
      </div>
    </EditorRow>
  )
}

export function DaysSection({ draft, update }: { draft: Trip; update: UpdateTrip }) {
  return (
    <EditorSection
      title="Days and plan"
      addLabel="Add a day"
      onAdd={() =>
        update((t) => {
          const last = t.days[t.days.length - 1]
          const day: TripDay = {
            date: nextDate(last.date),
            title: `Day ${t.days.length + 1}`,
            place: last.place,
            timeZone: last.timeZone,
            items: [],
          }
          return { ...t, days: [...t.days, day] }
        })
      }
    >
      {draft.days.map((day, i) => (
        <DayFields
          key={i}
          day={day}
          index={i}
          onChange={(next) => update((t) => ({ ...t, days: replaceAt(t.days, i, next) }))}
          onRemove={
            draft.days.length > 1
              ? () => update((t) => ({ ...t, days: removeAt(t.days, i) }))
              : undefined
          }
        />
      ))}
    </EditorSection>
  )
}
