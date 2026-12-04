import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'

import { TripSettings } from '@/components/settings/trip-settings'
import { PageLoading } from '@/components/trip/page-loading'
import { getSessionUser } from '@/lib/server/session'
import { createSqlExpenseStore, getSql } from '@/lib/server/store'
import { createTripStore } from '@/lib/server/trip-store'
import { usedIds } from '@/lib/trip/in-use'

type Params = PageProps<'/t/[tripId]/settings'>['params']

async function Settings({ params }: { params: Params }) {
  const { tripId } = await params
  const user = await getSessionUser()
  if (!user) redirect(`/login?next=/t/${encodeURIComponent(tripId)}/settings`)
  const sql = getSql()
  const trips = createTripStore(sql)
  const record = await trips.getForUser(tripId, user.id)
  if (!record) notFound()
  const [members, expenses] = await Promise.all([
    trips.listMembers(tripId),
    createSqlExpenseStore(sql).list(tripId),
  ])

  return (
    <TripSettings
      tripId={record.id}
      trip={record.trip}
      updatedAt={record.updatedAt}
      role={record.role}
      status={record.status}
      members={members}
      lockedIds={usedIds(expenses)}
    />
  )
}

export default function TripSettingsPage({ params }: PageProps<'/t/[tripId]/settings'>) {
  return (
    <main className="mx-auto max-w-md space-y-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">Trip settings</h1>
        <Link href="/trips" className="min-h-11 content-center text-sm text-sea">
          All trips
        </Link>
      </div>
      <Suspense fallback={<PageLoading label="Loading…" />}>
        <Settings params={params} />
      </Suspense>
    </main>
  )
}
