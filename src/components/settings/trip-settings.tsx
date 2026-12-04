'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'

import { TripEditor, type SubmitResult } from '@/components/editor/trip-editor'
import type { Member } from '@/lib/server/trip-store'
import { saveTrip } from '@/lib/trip-api'
import type { LockedIds } from '@/lib/trip/in-use'
import type { Trip } from '@/lib/trip/schema'

import { Members } from './members'
import { TripActions } from './trip-actions'

export interface TripSettingsProps {
  tripId: string
  trip: Trip
  updatedAt: string
  role: 'owner' | 'member'
  status: 'active' | 'archived'
  members: Member[]
  lockedIds: LockedIds
}

/** Change the trip, see who's on it, and start a new one. */
export function TripSettings(props: TripSettingsProps) {
  const { tripId, trip, role, status, members, lockedIds } = props
  const router = useRouter()
  const [updatedAt, setUpdatedAt] = useState(props.updatedAt)
  const [loaded, setLoaded] = useState(props.updatedAt)
  // A refresh (e.g. after Unarchive) brings a newer version: save against that one.
  if (loaded !== props.updatedAt) {
    setLoaded(props.updatedAt)
    setUpdatedAt(props.updatedAt)
  }
  const archived = status === 'archived'

  const save = async (next: Trip): Promise<SubmitResult> => {
    const result = await saveTrip(tripId, next, updatedAt)
    if (!result.ok) return result
    setUpdatedAt(result.updatedAt)
    toast.success('Trip saved')
    router.refresh()
    return { ok: true }
  }

  return (
    <div className="space-y-6">
      {archived ? (
        <p role="status" className="rounded-2xl bg-white/5 p-4 text-sm">
          This trip is archived: you can look, but not change it.
        </p>
      ) : null}
      <TripActions tripId={tripId} name={trip.name} role={role} status={status} />
      <Members tripId={tripId} trip={trip} role={role} initial={members} readOnly={archived} />
      <TripEditor
        initial={trip}
        submitLabel="Save changes"
        onSubmit={save}
        lockedIds={lockedIds}
        readOnly={archived}
      />
    </div>
  )
}
