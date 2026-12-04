'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { createTrip } from '@/lib/trip-api'
import { blankTrip, type BlankTripInput } from '@/lib/trip/defaults'
import { isValidTimeZone, type Trip } from '@/lib/trip/schema'
import { cn } from '@/lib/utils'
import { currencyForLocale } from '@/lib/world/currency'

import { SelectField, TextField, ZoneField, ZoneSuggestions } from './field'
import { PasteImport } from './paste-import'
import { TripEditor, type SubmitResult } from './trip-editor'

/** The browser's region's currency (en-GB → GBP), as a starting guess. */
const browserCurrency = (): string => {
  try {
    return currencyForLocale(navigator.language || 'en-US')
  } catch (error: unknown) {
    console.warn('Could not read this device’s region', error)
    return 'USD'
  }
}

const browserZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch (error: unknown) {
    console.warn('Could not read this device’s time zone', error)
    return 'UTC'
  }
}

/** Today's date where the person is, not in UTC. */
const today = (): string => {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

/** The traveller whose first name is the signed-in person's first name, if exactly one. */
const guessYou = (trip: Trip, userName: string): string | null => {
  const first = (name: string) => name.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
  const mine = first(userName)
  if (!mine) return null
  const matches = trip.people.filter((p) => first(p.name) === mine)
  return matches.length === 1 ? matches[0].id : null
}

type Mode = 'paste' | 'blank'

/**
 * Starting a trip, two ways: paste what your own AI chat read from your
 * itinerary (free; nothing runs on our server), or start from a blank form.
 * Either way the full editor shows the trip before it's created.
 */
export function NewTrip({ userName = '' }: { userName?: string }) {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('paste')
  const [basics, setBasics] = useState<BlankTripInput>(() => ({
    name: '',
    travellerName: userName,
    homeTimeZone: browserZone(),
    homeCurrency: browserCurrency(),
    startDate: today(),
  }))
  const [draft, setDraft] = useState<{ trip: Trip; checks: string[] } | null>(null)
  const [you, setYou] = useState<string | null>(null)

  const set = <K extends keyof BlankTripInput>(key: K, value: BlankTripInput[K]) =>
    setBasics((b) => ({ ...b, [key]: value }))

  const ready =
    basics.name.trim() !== '' &&
    basics.travellerName.trim() !== '' &&
    isValidTimeZone(basics.homeTimeZone) &&
    /^[A-Z]{3}$/.test(basics.homeCurrency) &&
    /^\d{4}-\d{2}-\d{2}$/.test(basics.startDate)

  const open = (trip: Trip, checks: string[]) => {
    setDraft({ trip, checks })
    setYou(guessYou(trip, userName || basics.travellerName))
  }

  const create = async (trip: Trip): Promise<SubmitResult> => {
    const personId = you && trip.people.some((p) => p.id === you) ? you : null
    const result = await createTrip(trip, personId)
    if (!result.ok) return result
    router.push(`/t/${result.id}`)
    return { ok: true }
  }

  if (draft) {
    return (
      <div className="space-y-4">
        {draft.checks.length > 0 ? (
          <section aria-label="Please check" className="rounded-2xl bg-white/5 p-4 text-sm">
            <h2 className="font-semibold">Please check ({draft.checks.length})</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {draft.checks.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </section>
        ) : null}
        <SelectField
          label="You are"
          value={you ?? ''}
          onChange={(v) => setYou(v === '' ? null : v)}
          options={[
            { value: '', label: 'Not one of the travellers' },
            ...draft.trip.people.map((p) => ({ value: p.id, label: p.name })),
          ]}
        />
        <TripEditor initial={draft.trip} submitLabel="Create trip" onSubmit={create} />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div
        className="surface grid grid-cols-2 gap-1 rounded-2xl p-1"
        role="group"
        aria-label="How to start"
      >
        {(
          [
            ['paste', 'Paste from your AI'],
            ['blank', 'Start blank'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === value}
            onClick={() => setMode(value)}
            className={cn(
              'min-h-11 rounded-xl text-sm font-medium',
              mode === value ? 'bg-white/10' : 'text-muted-foreground',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'paste' ? (
        <PasteImport
          fallback={{
            homeTimeZone: basics.homeTimeZone,
            homeCurrency: basics.homeCurrency,
            travellerName: userName || 'Me',
          }}
          onReady={open}
        />
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (ready) open(blankTrip(basics), [])
          }}
        >
          <ZoneSuggestions />
          <TextField
            label="Trip name"
            value={basics.name}
            placeholder="Goa with friends"
            onChange={(v) => set('name', v)}
          />
          <TextField
            label="Your name"
            value={basics.travellerName}
            onChange={(v) => set('travellerName', v)}
          />
          <ZoneField
            label="Home time zone"
            value={basics.homeTimeZone}
            onChange={(v) => set('homeTimeZone', v)}
          />
          <TextField
            label="Home currency"
            value={basics.homeCurrency}
            placeholder="INR"
            onChange={(v) => set('homeCurrency', v.toUpperCase().slice(0, 3))}
          />
          <TextField
            label="First day"
            type="date"
            value={basics.startDate}
            onChange={(v) => set('startDate', v)}
          />
          <Button type="submit" disabled={!ready} className="h-14 w-full rounded-2xl text-base">
            Continue
          </Button>
        </form>
      )}
    </div>
  )
}
