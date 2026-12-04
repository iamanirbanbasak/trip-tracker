'use client'

import { slugId } from '@/lib/trip/defaults'
import type { Trip } from '@/lib/trip/schema'

import { removeAt, replaceAt, type LockedIds, type UpdateTrip } from './edit-helpers'
import { EditorRow, EditorSection, TextField } from './field'

export function PeopleSection({
  draft,
  update,
  locked,
}: {
  draft: Trip
  update: UpdateTrip
  locked: LockedIds
}) {
  return (
    <EditorSection
      title="Travellers"
      description="Everyone whose spending you'll track."
      addLabel="Add a traveller"
      onAdd={() =>
        update((t) => {
          const name = `Traveller ${t.people.length + 1}`
          const id = slugId(
            name,
            t.people.map((p) => p.id),
          )
          return { ...t, people: [...t.people, { id, name }] }
        })
      }
    >
      {draft.people.map((person, i) => (
        <EditorRow
          key={person.id}
          heading={`Traveller ${i + 1}`}
          locked={locked.people.includes(person.id)}
          onRemove={
            draft.people.length > 1
              ? () =>
                  update((t) => ({
                    ...t,
                    people: removeAt(t.people, i),
                    // Their wallets become shared rather than pointing at nobody.
                    wallets: t.wallets.map((w) =>
                      w.owner === person.id ? { ...w, owner: null } : w,
                    ),
                  }))
              : undefined
          }
        >
          <TextField
            label="Name"
            value={person.name}
            onChange={(name) =>
              update((t) => ({ ...t, people: replaceAt(t.people, i, { ...person, name }) }))
            }
          />
        </EditorRow>
      ))}
    </EditorSection>
  )
}
