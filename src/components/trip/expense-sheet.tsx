'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { dateKeyIn, formatDayLabel, timeIn } from '@/lib/dates'
import type { SaveOutcome } from '@/hooks/use-expenses'
import {
  expenseErrorMessage,
  makeExpenseInputSchema,
  type Expense,
  type ExpenseInput,
} from '@/lib/expense'
import { resolveLocalTime, zoneAt, zoneLabel } from '@/lib/itinerary'
import { convert, currencySymbol, formatMoney, hasRate, mainCurrency, toHome } from '@/lib/money'
import { expenseDay } from '@/lib/stats'
import { walletEntryCurrency } from '@/lib/trip/lookup'
import type { Trip } from '@/lib/trip/schema'

import { CategoryIcon } from './category-icon'
import { ChoiceChips } from './choice-chips'
import { useTrip } from './trip-context'

interface Draft {
  amount: string
  currency: string
  category: string
  paidFrom: string
  loggedBy: string
  note: string
  day: string
  time: string
}

/** `₹2.85 per ฿, ₹94.55 per $`: what each spend currency is worth at home. */
const ratesLine = (trip: Trip): string => {
  const home = currencySymbol(trip.homeCurrency)
  const rates = trip.currencies
    .filter((c) => c.entry && c.code !== trip.homeCurrency)
    .map((c) => `${home}${c.rateToHome} per ${currencySymbol(c.code)}`)
  return rates.length > 0 ? `Rates: ${rates.join(', ')}` : `Amounts in ${trip.homeCurrency}`
}

/** The logger's own wallet if they have one, else the trip's first wallet. */
const defaultWallet = (trip: Trip, logger: string): string =>
  (trip.wallets.find((w) => w.owner === logger) ?? trip.wallets[0])?.id ?? ''

const initialDraft = (
  trip: Trip,
  expense: Expense | null,
  day: string,
  logger: string,
  now: Date,
): Draft => {
  if (expense) {
    return {
      amount: String(expense.amount),
      currency: expense.currency,
      category: expense.category,
      paidFrom: expense.paidFrom,
      loggedBy: expense.loggedBy,
      note: expense.note,
      day: expenseDay(trip, expense),
      time: timeIn(expense.spentAt, zoneAt(trip, expense.spentAt)),
    }
  }
  const zone = zoneAt(trip, now)
  const isToday = dateKeyIn(now, zone) === day
  const paidFrom = defaultWallet(trip, logger)
  return {
    amount: '',
    currency: walletEntryCurrency(trip, paidFrom),
    category: trip.categories[0].id,
    paidFrom,
    loggedBy: logger,
    note: '',
    day,
    time: isToday ? timeIn(now, zone) : '12:00',
  }
}

const parseAmount = (raw: string): number => Number(raw.replace(/,/g, '').trim())

export function ExpenseSheet({
  open,
  onOpenChange,
  expense,
  day,
  logger,
  onSave,
  onDelete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The expense being edited, or null to add a new one. */
  expense: Expense | null
  day: string
  logger: string
  onSave: (input: ExpenseInput, id?: string) => Promise<SaveOutcome>
  onDelete: (id: string) => Promise<unknown>
}) {
  const trip = useTrip()
  const [draft, setDraft] = useState<Draft>(() =>
    initialDraft(trip, expense, day, logger, new Date()),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }))

  const amount = parseAmount(draft.amount)
  const valid = Number.isFinite(amount) && amount > 0
  const home = valid && hasRate(trip, draft.currency) ? toHome(trip, amount, draft.currency) : 0
  const walletNote = trip.wallets.find((w) => w.id === draft.paidFrom)?.note
  const timeZone = resolveLocalTime(trip, draft.day, draft.time || '12:00').zone

  const choosePaidFrom = (wallet: string) => {
    setDraft((d) => ({
      ...d,
      paidFrom: wallet,
      // Pre-pick the wallet's natural currency, but only before an amount is typed.
      currency: d.amount ? d.currency : walletEntryCurrency(trip, wallet),
    }))
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const candidate = {
      amount,
      currency: draft.currency,
      category: draft.category,
      paidFrom: draft.paidFrom,
      loggedBy: draft.loggedBy,
      note: draft.note,
      spentAt: resolveLocalTime(trip, draft.day, draft.time || '12:00').iso,
    }
    const parsed = makeExpenseInputSchema(trip).safeParse(candidate)
    if (!parsed.success) {
      setError(expenseErrorMessage(parsed.error))
      return
    }
    setSaving(true)
    try {
      const outcome = await onSave(parsed.data, expense?.id)
      const homeMoney = formatMoney(home, trip.homeCurrency, { decimals: 2 })
      const money = `${formatMoney(amount, draft.currency)} ≈ ${homeMoney}`
      if (outcome === 'synced') {
        toast.success(expense ? 'Expense updated' : 'Expense saved', { description: money })
      } else {
        toast.success('Saved on this phone', {
          description: `${money}. It syncs to the other phone when you have signal.`,
        })
      }
      onOpenChange(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save. Check your connection.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!expense) return
    setSaving(true)
    try {
      await onDelete(expense.id)
      toast.success('Expense deleted')
      onOpenChange(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not delete. Check your connection.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <DrawerContent className="surface-raised mx-auto max-h-[94dvh] max-w-md rounded-t-3xl border-x-0 border-b-0">
        <DrawerHeader className="pb-1 text-left">
          <DrawerTitle className="font-display text-xl">
            {expense ? 'Edit expense' : 'Add expense'}
          </DrawerTitle>
          <DrawerDescription>{ratesLine(trip)}</DrawerDescription>
        </DrawerHeader>

        <form onSubmit={submit} className="flex min-h-0 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-4">
            <div className="space-y-2">
              <Label htmlFor="amount">Amount</Label>
              <div className="flex items-stretch gap-2">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-display text-2xl text-muted-foreground">
                    {currencySymbol(draft.currency)}
                  </span>
                  <Input
                    id="amount"
                    inputMode="decimal"
                    autoComplete="off"
                    enterKeyHint="done"
                    placeholder="0"
                    value={draft.amount}
                    onChange={(e) => set('amount', e.target.value.replace(/[^\d.,]/g, ''))}
                    className="surface h-14 pl-9 font-display text-3xl font-semibold md:text-3xl"
                    aria-invalid={error ? true : undefined}
                  />
                </div>
                <ChoiceChips
                  label="Currency"
                  value={draft.currency}
                  onChange={(c) => set('currency', c)}
                  columns={2}
                  className="w-[112px] shrink-0"
                  options={trip.currencies
                    .filter((c) => c.entry)
                    .map((c) => ({ value: c.code, label: c.code }))}
                />
              </div>
              <ConversionLine amount={valid ? amount : 0} currency={draft.currency} />
            </div>

            <div className="space-y-2">
              <Label asChild>
                <span>Category</span>
              </Label>
              <ChoiceChips
                label="Category"
                value={draft.category}
                onChange={(c) => set('category', c)}
                options={trip.categories.map((c) => ({
                  value: c.id,
                  label: c.label,
                  icon: <CategoryIcon category={c.id} className="size-7 bg-transparent!" />,
                }))}
              />
            </div>

            <div className="space-y-2">
              <Label asChild>
                <span>Paid from</span>
              </Label>
              <ChoiceChips
                label="Paid from"
                value={draft.paidFrom}
                onChange={choosePaidFrom}
                options={trip.wallets.map((w) => ({ value: w.id, label: w.shortLabel }))}
              />
              {walletNote ? <p className="text-xs text-muted-foreground">{walletNote}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="note">What was it?</Label>
              <Input
                id="note"
                placeholder="Lunch, ferry tickets…"
                maxLength={200}
                value={draft.note}
                onChange={(e) => set('note', e.target.value)}
                className="surface h-11 text-base md:text-base"
              />
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-3">
              <div className="space-y-2">
                <Label htmlFor="day">Day</Label>
                <Select value={draft.day} onValueChange={(d) => set('day', d)}>
                  <SelectTrigger id="day" className="surface h-11! w-full text-base">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {trip.days.map((d) => (
                      <SelectItem key={d.date} value={d.date} className="min-h-11 text-base">
                        {formatDayLabel(d.date)}, {d.place}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="time">{zoneLabel(trip, timeZone)} time</Label>
                <Input
                  id="time"
                  type="time"
                  value={draft.time}
                  onChange={(e) => set('time', e.target.value)}
                  className="surface h-11 w-28 text-base md:text-base [color-scheme:dark]"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label asChild>
                <span>Logged by</span>
              </Label>
              <ChoiceChips
                label="Logged by"
                value={draft.loggedBy}
                onChange={(p) => set('loggedBy', p)}
                columns={2}
                options={trip.people.map((p) => ({ value: p.id, label: p.name }))}
              />
            </div>

            {error ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            ) : null}
          </div>

          <div className="flex gap-2 border-t border-white/10 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {expense ? (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="surface h-12 px-4"
                    disabled={saving}
                  >
                    Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete this expense?</AlertDialogTitle>
                    <AlertDialogDescription>
                      {formatMoney(expense.amount, expense.currency)}
                      {expense.note ? ` for ${expense.note}` : ''} disappears from both phones.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep it</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={remove}>
                      Delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            ) : null}
            <Button
              type="submit"
              className="h-12 flex-1 rounded-xl text-base font-semibold"
              disabled={saving || !valid}
            >
              {saving ? 'Saving…' : expense ? 'Save changes' : 'Save expense'}
            </Button>
          </div>
        </form>
      </DrawerContent>
    </Drawer>
  )
}

function ConversionLine({ amount, currency }: { amount: number; currency: string }) {
  const trip = useTrip()
  const main = mainCurrency(trip)
  if (!hasRate(trip, currency)) {
    return (
      <p className="rounded-xl bg-white/5 px-3 py-2 text-sm text-muted-foreground">
        This trip has no rate for {currency}. Pick one of its currencies to save.
      </p>
    )
  }
  return (
    <p className="rounded-xl border border-sea/25 bg-sea-soft px-3 py-2 text-sm" aria-live="polite">
      <span className="font-display text-base font-semibold text-sea">
        {formatMoney(toHome(trip, amount, currency), trip.homeCurrency, { decimals: 2 })}
      </span>
      {currency !== main && main !== trip.homeCurrency ? (
        <span className="text-muted-foreground">
          {' '}
          ≈ {formatMoney(convert(trip, amount, currency, main), main, { decimals: 0 })}
        </span>
      ) : null}
    </p>
  )
}
