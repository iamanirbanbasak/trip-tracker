'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  CalendarDays,
  ChartPie,
  CloudOff,
  CloudUpload,
  List,
  MapPin,
  Plus,
  RefreshCw,
  LogOut,
  Settings,
  UserRound,
} from 'lucide-react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { ApiError, useExpenses, type SaveOutcome } from '@/hooks/use-expenses'
import { useLogger } from '@/hooks/use-logger'
import { useNow } from '@/hooks/use-now'
import { authClient } from '@/lib/auth-client'
import { dateKeyIn } from '@/lib/dates'
import type { Expense, ExpenseInput } from '@/lib/expense'
import { defaultDay, firstDay, zoneAt } from '@/lib/itinerary'
import { clearUserData } from '@/lib/local-data'
import { hardNavigate } from '@/lib/navigate'
import { formatMoney } from '@/lib/money'
import { byDay } from '@/lib/stats'
import { personName } from '@/lib/trip/lookup'
import { cn } from '@/lib/utils'

import { AllExpensesView } from './all-expenses-view'
import { DayStrip } from './day-strip'
import { DayView } from './day-view'
import { ExpenseSheet } from './expense-sheet'
import { HomeClock } from './home-clock'
import { LoggerPicker } from './logger-picker'
import { NearbyView } from './nearby-view'
import { SummaryView } from './summary-view'
import { useTrip, useTripMeta } from './trip-context'

type Tab = 'day' | 'nearby' | 'expenses' | 'summary'

const TABS: { id: Tab; label: string; icon: typeof List }[] = [
  { id: 'day', label: 'Day plan', icon: CalendarDays },
  { id: 'nearby', label: 'Nearby', icon: MapPin },
  { id: 'expenses', label: 'Expenses', icon: List },
  { id: 'summary', label: 'Summary', icon: ChartPie },
]

interface SheetState {
  open: boolean
  expense: Expense | null
  /** Bumped on every open so the form remounts with fresh defaults. */
  key: number
}

export function TripApp({ userId }: { userId: string }) {
  const trip = useTrip()
  const now = useNow()
  const meta = useTripMeta()
  const archived = meta.status === 'archived'
  const { ready, logger, lastPicked, linked, setLogger } = useLogger(userId)
  const { expenses, pendingCount, offline, error, isLoading, add, update, remove, sync, refresh } =
    useExpenses(meta.tripId, userId)
  const [tab, setTab] = useState<Tab>('day')
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  const [sheet, setSheet] = useState<SheetState>({ open: false, expense: null, key: 0 })
  const [changingLogger, setChangingLogger] = useState(false)

  const today = now ? dateKeyIn(now, zoneAt(trip, now)) : null
  const selectedDay = pickedDay ?? defaultDay(trip, today ?? firstDay(trip))
  const spentByDay = Object.fromEntries(byDay(trip, expenses).map((d) => [d.date, d.total]))

  // Server render and first paint, before this phone's storage can be read.
  if (!ready) return <div className="min-h-dvh" />

  // The picker is shown on every open and every return to the app; underneath,
  // the app keeps running for whoever logged last, so nothing in progress is lost.
  const activeLogger: string = logger ?? lastPicked ?? trip.people[0].id
  const picker =
    logger === null || changingLogger ? (
      <LoggerPicker
        current={lastPicked}
        onPick={(p: string) => {
          setLogger(p)
          setChangingLogger(false)
        }}
      />
    ) : null

  const openAdd = () => setSheet((s) => ({ open: true, expense: null, key: s.key + 1 }))
  const openEdit = (expense: Expense) => setSheet((s) => ({ open: true, expense, key: s.key + 1 }))
  const save = (input: ExpenseInput, id?: string): Promise<SaveOutcome> =>
    id ? update(id, input) : add(input)

  const syncNow = async () => {
    const { synced, pending } = await sync()
    if (pending === 0) toast.success(synced > 0 ? 'Everything is synced' : 'Nothing waiting')
    else toast('Still no signal', { description: `${pending} change(s) wait on this phone.` })
  }

  /** Delete straight away, with an Undo that puts the same expense back. */
  const deleteWithUndo = async (expense: Expense) => {
    let outcome: SaveOutcome
    try {
      outcome = await remove(expense.id)
    } catch (error: unknown) {
      console.error('Delete failed', error)
      toast.error(
        error instanceof Error ? error.message : 'Could not delete. Check your connection.',
      )
      return
    }
    const { amount, currency, category, paidFrom, loggedBy, note, spentAt } = expense
    toast.success(outcome === 'synced' ? 'Expense deleted' : 'Deleted on this phone', {
      description: `${formatMoney(amount, currency)}${note ? `, ${note}` : ''}${
        outcome === 'queued' ? '. The other phone sees it once you have signal.' : ''
      }`,
      duration: 8000,
      action: {
        label: 'Undo',
        onClick: () => {
          add({ amount, currency, category, paidFrom, loggedBy, note, spentAt })
            .then((restored) =>
              toast.success(restored === 'synced' ? 'Expense restored' : 'Restored on this phone'),
            )
            .catch((error: unknown) => {
              console.error('Undo delete failed', error)
              toast.error('Could not restore it. Add it again from Add expense.')
            })
        },
      },
    })
  }
  /** Remove this person's cached trip pages and data from the phone. */
  const wipePhone = async (keepOutbox: boolean) => {
    try {
      clearUserData(window.localStorage, userId, { keepOutbox })
      if ('caches' in window) {
        // Saved pages hold trip details; scripts are re-fetched next time.
        const names = await caches.keys()
        const saved = names.filter((n) => n.startsWith('trip-'))
        await Promise.all(saved.map((n) => caches.delete(n)))
      }
    } catch (error: unknown) {
      console.warn('Could not clear this phone’s saved trip data', error)
    }
  }

  /**
   * Sign out and leave nothing of this person's trips on a shared phone. The
   * cached trip always goes. If the server can't be reached the session is still
   * live, so say so, and keep only unsynced expenses until they can be sent.
   */
  const signOut = async () => {
    if (pendingCount > 0) {
      const what = pendingCount === 1 ? '1 expense hasn’t' : `${pendingCount} expenses haven’t`
      const sure = window.confirm(
        `${what} synced yet. Signing out deletes ${pendingCount === 1 ? 'it' : 'them'} from this phone. Sign out anyway?`,
      )
      if (!sure) return
    }
    let status: 'done' | 'offline' = 'done'
    try {
      const { error } = await authClient.signOut()
      // Only "no session" (401) means signed out already; anything else did not end it.
      if (error && error.status !== 401) status = 'offline'
    } catch (error: unknown) {
      console.error('Sign-out request failed', error)
      status = 'offline'
    }
    await wipePhone(status === 'offline')
    if (status === 'offline') {
      toast.error('Could not sign out', {
        description: 'No connection. You are still signed in; try again when you have signal.',
      })
      return
    }
    hardNavigate('/login')
  }

  const loggerName = personName(trip, activeLogger)

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <header className="sticky top-0 z-20 border-b border-[var(--surface-edge)] bg-black px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-lg leading-tight font-extrabold">{trip.name}</h1>
            <HomeClock now={now} />
          </div>
          {pendingCount > 0 ? (
            <button
              type="button"
              onClick={syncNow}
              className="surface inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium whitespace-nowrap text-chart-4 focus-visible:outline-2"
            >
              <CloudUpload className="size-4" aria-hidden />
              {pendingCount} to sync
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setChangingLogger(true)}
            disabled={linked !== null}
            className="surface inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full pr-3 pl-2.5 text-sm whitespace-nowrap focus-visible:outline-2"
          >
            <UserRound className="size-4 text-sea" aria-hidden />
            <span>
              Logging as <strong className="font-semibold">{loggerName}</strong>
            </span>
          </button>
          <Link
            href={`/t/${meta.tripId}/settings`}
            aria-label="Trip settings"
            className="surface inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2"
          >
            <Settings className="size-4" aria-hidden />
          </Link>
          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            className="surface inline-flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2"
          >
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
        {tab === 'day' ? (
          <div className="mt-3">
            <DayStrip
              selected={selectedDay}
              today={today}
              spentByDay={spentByDay}
              onSelect={setPickedDay}
            />
          </div>
        ) : null}
      </header>

      <main className="flex-1 px-4 pt-2 pb-[calc(10.5rem+env(safe-area-inset-bottom))]">
        {archived ? (
          <p
            role="status"
            className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-white/5 px-3 py-2 text-sm"
          >
            <span>This trip is archived: you can look, but not change it.</span>
            <Link href="/trips" className="shrink-0 text-sea">
              All trips
            </Link>
          </p>
        ) : null}
        {offline ? (
          <p
            role="status"
            className="mb-3 flex items-start gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs text-muted-foreground"
          >
            <CloudOff className="mt-px size-4 shrink-0" aria-hidden />
            <span>
              No signal. Showing this phone&apos;s copy; anything you add syncs when you&apos;re
              back online.
            </span>
          </p>
        ) : error ? (
          <div
            role="alert"
            className="surface mb-4 flex items-start justify-between gap-3 rounded-xl border-primary/50 p-3 text-sm"
          >
            <span>
              {error instanceof ApiError
                ? error.message
                : 'No signal, and this phone has no saved copy yet. You can still add expenses.'}
            </span>
            <Button size="sm" variant="outline" onClick={() => refresh()}>
              <RefreshCw /> Retry
            </Button>
          </div>
        ) : null}
        {isLoading && expenses.length === 0 ? (
          <p className="py-2 text-sm text-muted-foreground">Loading expenses…</p>
        ) : null}

        {tab === 'day' ? <DayView date={selectedDay} now={now} onJumpToDay={setPickedDay} /> : null}
        {tab === 'expenses' ? (
          <AllExpensesView expenses={expenses} onEdit={openEdit} onDelete={deleteWithUndo} />
        ) : null}
        {tab === 'nearby' ? <NearbyView today={today} /> : null}
        {tab === 'summary' ? <SummaryView expenses={expenses} /> : null}
      </main>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30">
        <div className="pointer-events-auto mx-auto max-w-md px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
          {archived ? null : (
            <Button
              onClick={openAdd}
              className="mb-3 h-14 w-full rounded-2xl text-base font-semibold shadow-lg shadow-black/60"
            >
              <Plus className="size-5" /> Add expense
            </Button>
          )}
          <nav aria-label="Sections" className="surface-raised grid grid-cols-4 rounded-2xl p-1">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id)
                  window.scrollTo({ top: 0 })
                }}
                aria-current={tab === id ? 'page' : undefined}
                className={cn(
                  'flex flex-col items-center gap-0.5 rounded-xl py-2 text-xs font-medium transition-colors focus-visible:outline-2',
                  tab === id ? 'bg-white/10 text-foreground' : 'text-muted-foreground',
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </button>
            ))}
          </nav>
        </div>
      </div>

      <ExpenseSheet
        key={sheet.key}
        open={sheet.open}
        onOpenChange={(open) => setSheet((s) => ({ ...s, open }))}
        expense={sheet.expense}
        day={selectedDay}
        logger={activeLogger}
        onSave={save}
        onDelete={remove}
      />
      {picker}
    </div>
  )
}
