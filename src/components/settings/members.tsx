'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { SelectField, TextField } from '@/components/editor/field'
import { Button } from '@/components/ui/button'
import type { Member } from '@/lib/server/trip-store'
import { inviteMember, removeMember } from '@/lib/trip-api'
import { personName } from '@/lib/trip/lookup'
import type { Trip } from '@/lib/trip/schema'

/**
 * Who can open this trip. The owner adds companions by their Gmail address and
 * says which traveller they are; nothing is emailed, they just sign in.
 */
export function Members({
  tripId,
  trip,
  role,
  initial,
  readOnly = false,
}: {
  tripId: string
  trip: Trip
  role: 'owner' | 'member'
  initial: Member[]
  /** An archived trip: the list only, no changes. */
  readOnly?: boolean
}) {
  const [members, setMembers] = useState(initial)
  const [email, setEmail] = useState('')
  const [personId, setPersonId] = useState('')
  const [busy, setBusy] = useState(false)
  const isOwner = role === 'owner' && !readOnly

  const invite = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    const result = await inviteMember(tripId, email.trim(), personId === '' ? null : personId)
    setBusy(false)
    if (!result.ok) {
      toast.error('Could not add them', { description: result.message })
      return
    }
    setMembers(result.members)
    setEmail('')
    toast.success('Added. Ask them to sign in with that Gmail address.')
  }

  const remove = async (target: Member) => {
    const result = await removeMember(tripId, target.email)
    if (!result.ok) {
      toast.error('Could not remove them', { description: result.message })
      return
    }
    setMembers((list) => list.filter((m) => m.email !== target.email))
  }

  return (
    <section className="surface space-y-4 rounded-2xl p-4" aria-label="People on this trip">
      <h2 className="font-display text-lg font-bold">People on this trip</h2>
      <ul className="space-y-2">
        {members.map((m) => (
          <li
            key={m.email}
            className="flex items-center justify-between gap-3 rounded-xl bg-white/5 p-3"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{m.email}</span>
              <span className="block text-xs text-muted-foreground">
                {m.role === 'owner' ? 'Owner' : 'Member'}
                {m.personId ? `, ${personName(trip, m.personId)}` : ''}
                {m.userId ? '' : ' (hasn’t signed in yet)'}
              </span>
            </span>
            {isOwner && m.role !== 'owner' ? (
              <button
                type="button"
                onClick={() => remove(m)}
                aria-label={`Remove ${m.email}`}
                className="min-h-11 px-2 text-sm text-destructive"
              >
                Remove
              </button>
            ) : null}
          </li>
        ))}
      </ul>

      {isOwner ? (
        <form onSubmit={invite} className="space-y-3">
          <TextField
            label="Their Gmail address"
            type="email"
            value={email}
            placeholder="friend@gmail.com"
            onChange={setEmail}
          />
          <SelectField
            label="They are"
            value={personId}
            onChange={setPersonId}
            options={[
              { value: '', label: 'Not a traveller' },
              ...trip.people.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <Button type="submit" disabled={busy || !email.includes('@')} className="h-11 w-full">
            Invite
          </Button>
        </form>
      ) : null}
    </section>
  )
}
