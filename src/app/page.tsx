import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { PageLoading } from '@/components/trip/page-loading'
import { homeDestination } from '@/lib/server/home'
import { getSessionUser } from '@/lib/server/session'
import { getSql } from '@/lib/server/store'
import { createTripStore } from '@/lib/server/trip-store'

/** Straight into your most recent active trip, or to starting one. */
async function GoHome(): Promise<never> {
  const user = await getSessionUser()
  if (!user) redirect('/login')
  redirect(homeDestination(await createTripStore(getSql()).listForUser(user.id)))
}

export default function HomePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <GoHome />
    </Suspense>
  )
}
