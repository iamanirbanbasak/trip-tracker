'use client'

import { slugId } from '@/lib/trip/defaults'
import type { Stay, Trip } from '@/lib/trip/schema'

import { datesBetween, nextDate, removeAt, replaceAt, type UpdateTrip } from './edit-helpers'
import { EditorRow, EditorSection, TextField } from './field'

export function StaysSection({ draft, update }: { draft: Trip; update: UpdateTrip }) {
  return (
    <EditorSection
      title="Stays"
      description="Where you sleep each night. Check-out is the morning after the last night."
      addLabel="Add a stay"
      onAdd={() =>
        update((t) => {
          const night = t.days[0].date
          const stay: Stay = {
            id: slugId(
              `Stay ${t.stays.length + 1}`,
              t.stays.map((s) => s.id),
            ),
            name: 'Hotel',
            area: '',
            address: 'Address',
            nights: [night],
            checkIn: '14:00',
            checkOut: '11:00',
            checkOutDate: nextDate(night),
            room: '',
            perks: '',
            watchOut: '',
          }
          return { ...t, stays: [...t.stays, stay] }
        })
      }
    >
      {draft.stays.map((stay, i) => {
        const set = (changes: Partial<Stay>) =>
          update((t) => ({ ...t, stays: replaceAt(t.stays, i, { ...stay, ...changes }) }))
        const first = stay.nights[0] ?? ''
        const last = stay.nights[stay.nights.length - 1] ?? ''
        const setNights = (from: string, to: string) => {
          const nights = datesBetween(from, to)
          if (nights.length === 0) return
          set({ nights, checkOutDate: nextDate(nights[nights.length - 1]) })
        }
        return (
          <EditorRow
            key={stay.id}
            heading={stay.name || `Stay ${i + 1}`}
            onRemove={() => update((t) => ({ ...t, stays: removeAt(t.stays, i) }))}
          >
            <TextField label="Name" value={stay.name} onChange={(name) => set({ name })} />
            <TextField
              label="Address"
              value={stay.address}
              onChange={(address) => set({ address })}
            />
            <TextField label="Area" value={stay.area} onChange={(area) => set({ area })} />
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label="First night"
                type="date"
                value={first}
                onChange={(d) => setNights(d, last < d ? d : last)}
              />
              <TextField
                label="Last night"
                type="date"
                value={last}
                onChange={(d) => setNights(first, d)}
              />
              <TextField
                label="Check in from"
                value={stay.checkIn}
                onChange={(checkIn) => set({ checkIn })}
              />
              <TextField
                label="Check out by"
                value={stay.checkOut}
                onChange={(checkOut) => set({ checkOut })}
              />
            </div>
            <TextField label="Room" value={stay.room} onChange={(room) => set({ room })} />
            <TextField
              label="Phone (optional)"
              type="tel"
              value={stay.phone ?? ''}
              onChange={(phone) => set({ phone: phone === '' ? undefined : phone })}
            />
            <TextField
              label="Good to know"
              value={stay.perks}
              onChange={(perks) => set({ perks })}
            />
            <TextField
              label="Watch out for"
              value={stay.watchOut}
              onChange={(watchOut) => set({ watchOut })}
            />
          </EditorRow>
        )
      })}
    </EditorSection>
  )
}
