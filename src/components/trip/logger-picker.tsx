'use client'

import { cn } from '@/lib/utils'

import { useTrip } from './trip-context'

export function LoggerPicker({
  current,
  onPick,
}: {
  current: string | null
  onPick: (person: string) => void
}) {
  const { people } = useTrip()
  return (
    // A full-screen layer over the app, so whatever was open underneath survives.
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whose-phone-heading"
      className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-background"
    >
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-6 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <div className="space-y-3">
          <h1
            id="whose-phone-heading"
            className="font-display text-4xl leading-[1.05] font-extrabold text-balance"
          >
            Whose phone is this?
          </h1>
          <p className="text-muted-foreground">
            Expenses you add from this phone are marked as logged by you. You can change it later
            from the top bar.
          </p>
        </div>
        <div className="grid gap-3">
          {people.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onPick(p.id)}
              className={cn(
                'surface rounded-2xl px-5 py-5 text-left font-display text-2xl font-bold transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2',
                current === p.id && 'highlight',
              )}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
