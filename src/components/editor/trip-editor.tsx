'use client'

import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { tripProblems } from '@/lib/trip/problems'
import { tripSchema, type Trip } from '@/lib/trip/schema'

import { BasicsSection } from './basics-section'
import { ZoneSuggestions } from './field'
import { DaysSection } from './days-section'
import { NO_LOCKS, type LockedIds, type UpdateTrip } from './edit-helpers'
import { LegsSection } from './legs-section'
import { MoneySection } from './money-section'
import { PeopleSection } from './people-section'
import { StaysSection } from './stays-section'

export type { LockedIds } from './edit-helpers'

export type SubmitResult = { ok: true } | { ok: false; message: string; stale?: boolean }

/**
 * Edits a whole trip, section by section. Saving stays off while anything is
 * invalid, and every problem is listed in plain words at the top.
 */
export function TripEditor({
  initial,
  submitLabel,
  onSubmit,
  lockedIds = NO_LOCKS,
  readOnly = false,
}: {
  initial: Trip
  submitLabel: string
  onSubmit: (trip: Trip) => Promise<SubmitResult>
  lockedIds?: LockedIds
  readOnly?: boolean
}) {
  const [draft, setDraft] = useState<Trip>(initial)
  const [saving, setSaving] = useState(false)
  const [refusal, setRefusal] = useState<{ message: string; stale: boolean } | null>(null)
  const problems = useMemo(() => tripProblems(draft), [draft])

  const update: UpdateTrip = (change) => {
    setRefusal(null)
    setDraft((current) => change(current))
  }

  const submit = async () => {
    // Plan items stay where they are while being edited; they're put in time order here.
    const ordered: Trip = {
      ...draft,
      days: draft.days.map((d) => ({ ...d, items: [...d.items].sort((a, b) => a.at - b.at) })),
    }
    const parsed = tripSchema.safeParse(ordered)
    if (!parsed.success) return
    setSaving(true)
    let succeeded = false
    try {
      const result = await onSubmit(parsed.data)
      succeeded = result.ok
      if (!result.ok) setRefusal({ message: result.message, stale: Boolean(result.stale) })
    } finally {
      // After success the page moves on; staying disabled stops a second tap saving twice.
      if (!succeeded) setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      {problems.length > 0 ? (
        <section
          id="trip-problems"
          aria-label="Problems"
          className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
        >
          <h2 className="font-semibold">Problems ({problems.length})</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <ZoneSuggestions />
      <fieldset disabled={readOnly} className="space-y-4">
        <BasicsSection draft={draft} update={update} />
        <PeopleSection draft={draft} update={update} locked={lockedIds} />
        <MoneySection draft={draft} update={update} locked={lockedIds} />
        <DaysSection draft={draft} update={update} />
        <LegsSection draft={draft} update={update} />
        <StaysSection draft={draft} update={update} />
      </fieldset>

      {refusal ? (
        <div role="alert" className="space-y-3 rounded-2xl bg-white/5 p-4 text-sm">
          {refusal.stale ? (
            <>
              <p className="font-semibold">Someone else changed this trip</p>
              <p className="text-muted-foreground">
                Your changes are still here. Reload to see theirs, then make yours again.
              </p>
              <Button variant="outline" onClick={() => window.location.reload()}>
                Reload
              </Button>
            </>
          ) : (
            <p>{refusal.message}</p>
          )}
        </div>
      ) : null}

      {readOnly ? null : (
        <div className="sticky bottom-0 bg-background/95 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {problems.length > 0 ? (
            <a href="#trip-problems" className="mb-2 block text-center text-sm text-destructive">
              See the problems above
            </a>
          ) : null}
          <Button
            onClick={submit}
            disabled={saving || problems.length > 0}
            className="h-14 w-full rounded-2xl text-base font-semibold"
          >
            {saving ? 'Saving…' : submitLabel}
          </Button>
        </div>
      )}
    </div>
  )
}
