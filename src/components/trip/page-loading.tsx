/** The static shell shown while a signed-in page checks who you are. */
export function PageLoading({ label = 'Opening your trip…' }: { label?: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-6">
      <p className="text-sm text-muted-foreground" role="status">
        {label}
      </p>
    </main>
  )
}
