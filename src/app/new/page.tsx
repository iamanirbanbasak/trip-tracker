import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { NewTrip } from '@/components/editor/new-trip'
import { PageLoading } from '@/components/trip/page-loading'
import { getSessionUser } from '@/lib/server/session'

async function StartTrip() {
  const user = await getSessionUser()
  if (!user) redirect('/login?next=/new')
  return <NewTrip userName={user.name} />
}

export default function NewTripPage() {
  return (
    <main className="mx-auto max-w-md space-y-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-8">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-3xl font-extrabold">Start a trip</h1>
          <Link href="/trips" className="min-h-11 content-center text-sm text-sea">
            All trips
          </Link>
        </div>
        <p className="text-muted-foreground">
          A few answers to begin. You&apos;ll add days, stays and money next.
        </p>
      </div>
      <Suspense fallback={<PageLoading label="Loading…" />}>
        <StartTrip />
      </Suspense>
    </main>
  )
}
