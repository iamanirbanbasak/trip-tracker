import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { PageLoading } from '@/components/trip/page-loading'
import { formatDateRange } from '@/lib/dates'
import { getSessionUser } from '@/lib/server/session'
import { getSql } from '@/lib/server/store'
import { createTripStore, type TripSummary } from '@/lib/server/trip-store'

function TripLink({ trip }: { trip: TripSummary }) {
  return (
    <li>
      <Link
        href={`/t/${trip.id}`}
        className="surface flex min-h-16 items-center justify-between gap-3 rounded-2xl px-4 py-3"
      >
        <span className="min-w-0">
          <span className="block truncate font-display text-lg font-bold">{trip.name}</span>
          <span className="block text-xs text-muted-foreground">
            {formatDateRange(trip.firstDay, trip.lastDay)}
            {trip.role === 'member' ? ', shared with you' : ''}
          </span>
        </span>
      </Link>
    </li>
  )
}

async function TripList() {
  const user = await getSessionUser()
  if (!user) redirect('/login?next=/trips')
  const trips = await createTripStore(getSql()).listForUser(user.id)
  const active = trips.filter((t) => t.status === 'active')
  const archived = trips.filter((t) => t.status === 'archived')

  return (
    <div className="space-y-6">
      {active.length > 0 ? (
        <ul className="space-y-2">
          {active.map((t) => (
            <TripLink key={t.id} trip={t} />
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No current trips.</p>
      )}
      {archived.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Archived</h2>
          <ul className="space-y-2 opacity-80">
            {archived.map((t) => (
              <TripLink key={t.id} trip={t} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

export default function TripsPage() {
  return (
    <main className="mx-auto max-w-md space-y-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">Your trips</h1>
        <Link href="/new" className="min-h-11 content-center text-sm font-medium text-sea">
          Start a trip
        </Link>
      </div>
      <Suspense fallback={<PageLoading label="Loading…" />}>
        <TripList />
      </Suspense>
    </main>
  )
}
