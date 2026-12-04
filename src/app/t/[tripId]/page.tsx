import { notFound, redirect } from 'next/navigation'
import { Suspense } from 'react'

import { PageLoading } from '@/components/trip/page-loading'
import { TripApp } from '@/components/trip/trip-app'
import { TripProvider } from '@/components/trip/trip-context'
import { getSessionUser } from '@/lib/server/session'
import { getSql } from '@/lib/server/store'
import { createTripStore } from '@/lib/server/trip-store'

type Params = PageProps<'/t/[tripId]'>['params']

/** Only members get past here; anyone else sees "not found", never the trip. */
async function Trip({ params }: { params: Params }) {
  const { tripId } = await params
  const user = await getSessionUser()
  if (!user) redirect(`/login?next=/t/${encodeURIComponent(tripId)}`)
  const trips = createTripStore(getSql())
  const record = await trips.getForUser(tripId, user.id)
  if (!record) notFound()
  await trips.markOpened(tripId, user.id)

  return (
    <TripProvider
      trip={record.trip}
      meta={{
        tripId: record.id,
        role: record.role,
        personId: record.personId,
        status: record.status,
      }}
    >
      <TripApp userId={user.id} />
    </TripProvider>
  )
}

export default function TripPage({ params }: PageProps<'/t/[tripId]'>) {
  return (
    <Suspense fallback={<PageLoading />}>
      <Trip params={params} />
    </Suspense>
  )
}
