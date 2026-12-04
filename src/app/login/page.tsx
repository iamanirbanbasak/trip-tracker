import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { GoogleSignIn } from '@/components/auth/google-sign-in'
import { safeNext } from '@/lib/safe-next'
import { readAuthEnv } from '@/lib/server/auth-options'
import { getSessionUser } from '@/lib/server/session'

type SearchParams = PageProps<'/login'>['searchParams']

/** The request-dependent part: already signed in goes straight on; else the button. */
async function SignInAction({ searchParams }: { searchParams: SearchParams }) {
  const next = safeNext((await searchParams).next)
  if (readAuthEnv() === null) {
    return (
      <p role="status" className="rounded-xl bg-white/5 p-4 text-sm text-ink-soft">
        Sign-in isn&apos;t set up yet. Add DATABASE_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and
        BETTER_AUTH_SECRET, then run npm run db:migrate.
      </p>
    )
  }
  if (await getSessionUser()) redirect(next)
  return <GoogleSignIn next={next} />
}

export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6">
      <div className="space-y-3">
        <h1 className="font-display text-4xl leading-[1.05] font-extrabold">Trip Spends</h1>
        <p className="text-muted-foreground">
          Your itinerary, tonight&apos;s stay and a shared expense list for everyone on the trip.
          Sign in to see your trips.
        </p>
      </div>
      <Suspense fallback={<div className="h-14 rounded-2xl bg-white/5" />}>
        <SignInAction searchParams={searchParams} />
      </Suspense>
      <p className="text-xs text-muted-foreground">
        Your trips are private: only people you invite can see them.{' '}
        <Link href="/privacy" className="underline underline-offset-4">
          Privacy
        </Link>
      </p>
    </main>
  )
}
