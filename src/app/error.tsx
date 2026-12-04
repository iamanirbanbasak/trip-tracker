'use client'

import { useEffect } from 'react'

import { Button } from '@/components/ui/button'

/** Shown instead of a blank page when something on the page fails to render. */
export default function ErrorScreen({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error('The trip page failed to render', error)
  }, [error])

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="font-display text-2xl font-bold">Something went wrong</h1>
      <p className="text-muted-foreground">
        The trip couldn&apos;t be shown. Your expenses are safe. Try again, and if it keeps
        happening, reload the app.
      </p>
      <Button onClick={() => retry()} className="h-12 rounded-xl">
        Try again
      </Button>
    </main>
  )
}
