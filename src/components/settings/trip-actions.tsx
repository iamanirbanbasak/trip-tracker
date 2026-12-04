'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'

import { TextField } from '@/components/editor/field'
import { Button } from '@/components/ui/button'
import { deleteTrip, setTripStatus } from '@/lib/trip-api'

type Open = 'none' | 'new' | 'delete'

/**
 * Starting over and cleaning up. Starting a new trip archives this one only if
 * it's yours; deleting is owner-only and needs the trip's exact name typed in.
 */
export function TripActions({
  tripId,
  name,
  role,
  status,
}: {
  tripId: string
  name: string
  role: 'owner' | 'member'
  status: 'active' | 'archived'
}) {
  const router = useRouter()
  const [open, setOpen] = useState<Open>('none')
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const isOwner = role === 'owner'

  const startNew = async () => {
    if (isOwner && status === 'active') {
      setBusy(true)
      const result = await setTripStatus(tripId, 'archived')
      setBusy(false)
      if (!result.ok) {
        toast.error('Could not archive this trip', { description: result.message })
        return
      }
    }
    router.push('/new')
  }

  const unarchive = async () => {
    setBusy(true)
    const result = await setTripStatus(tripId, 'active')
    setBusy(false)
    if (!result.ok) {
      toast.error('Could not unarchive', { description: result.message })
      return
    }
    router.refresh()
  }

  const remove = async () => {
    setBusy(true)
    const result = await deleteTrip(tripId)
    setBusy(false)
    if (!result.ok) {
      toast.error('Could not delete the trip', { description: result.message })
      return
    }
    toast.success(`${name} deleted`)
    router.push('/trips')
  }

  return (
    <section className="surface space-y-3 rounded-2xl p-4" aria-label="Trip actions">
      {open === 'new' ? (
        <div className="space-y-3 rounded-xl bg-white/5 p-3 text-sm">
          <p>
            {name} will be archived: you can still look at it from All trips, but not change it.
          </p>
          <div className="flex gap-2">
            <Button onClick={startNew} disabled={busy} className="h-11 flex-1">
              Archive and start
            </Button>
            <Button variant="outline" onClick={() => setOpen('none')} className="h-11">
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button
          variant="outline"
          className="h-11 w-full"
          disabled={busy}
          onClick={() => (isOwner && status === 'active' ? setOpen('new') : void startNew())}
        >
          Start a new trip
        </Button>
      )}

      {isOwner && status === 'archived' ? (
        <Button variant="outline" className="h-11 w-full" disabled={busy} onClick={unarchive}>
          Unarchive
        </Button>
      ) : null}

      {isOwner ? (
        open === 'delete' ? (
          <div className="space-y-3 rounded-xl border border-destructive/40 p-3 text-sm">
            <p>
              This deletes {name}, its plan and every expense, for everyone on it. It can&apos;t be
              undone.
            </p>
            <TextField label="Type the trip name to confirm" value={typed} onChange={setTyped} />
            <div className="flex gap-2">
              <Button
                variant="destructive"
                className="h-11 flex-1"
                disabled={busy || typed !== name}
                onClick={remove}
              >
                Delete forever
              </Button>
              <Button variant="outline" onClick={() => setOpen('none')} className="h-11">
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button
            variant="ghost"
            className="h-11 w-full text-destructive"
            onClick={() => {
              setTyped('')
              setOpen('delete')
            }}
          >
            Delete trip
          </Button>
        )
      ) : null}
    </section>
  )
}
