import { dateKeyIn } from './dates'
import type { Expense } from './expense'
import { firstDay, lastDay, tripDates, zoneAt } from './itinerary'
import { convert, expenseHome, expenseMain, hasRate, mainCurrency } from './money'
import type { Trip, Wallet } from './trip/schema'

const round2 = (n: number): number => Math.round(n * 100) / 100

/**
 * The trip day an expense belongs to: its local date where you were (home
 * before take-off, the destination after), clamped into the trip window.
 */
export const expenseDay = (trip: Trip, e: Pick<Expense, 'spentAt'>): string => {
  const key = dateKeyIn(e.spentAt, zoneAt(trip, e.spentAt))
  if (key < firstDay(trip)) return firstDay(trip)
  if (key > lastDay(trip)) return lastDay(trip)
  return key
}

export const sortNewestFirst = (expenses: readonly Expense[]): Expense[] =>
  [...expenses].sort((a, b) => b.spentAt.localeCompare(a.spentAt))

export interface Totals {
  /** In the home currency. */
  home: number
  /** In the trip's main currency. */
  main: number
  count: number
}

export const totals = (trip: Trip, expenses: readonly Expense[]): Totals => ({
  home: round2(expenses.reduce((sum, e) => sum + expenseHome(trip, e), 0)),
  main: round2(expenses.reduce((sum, e) => sum + expenseMain(trip, e), 0)),
  count: expenses.length,
})

export interface CategoryTotal {
  category: string
  home: number
  count: number
}

/** Ids used by expenses that the trip's own list doesn't have, in first-seen order. */
const orphanIds = (known: readonly string[], used: readonly string[]): string[] =>
  [...new Set(used)].filter((id) => !known.includes(id))

/**
 * One row per category in the trip's category order, including empty ones,
 * then one per category the trip no longer has but expenses still use.
 */
export const byCategory = (trip: Trip, expenses: readonly Expense[]): CategoryTotal[] => {
  const known = trip.categories.map((c) => c.id)
  const ids = [
    ...known,
    ...orphanIds(
      known,
      expenses.map((e) => e.category),
    ),
  ]
  return ids.map((id) => {
    const matching = expenses.filter((e) => e.category === id)
    return { category: id, home: totals(trip, matching).home, count: matching.length }
  })
}

export type DayTotal = { date: string; total: number } & Record<string, number>

export const byDay = (trip: Trip, expenses: readonly Expense[]): DayTotal[] =>
  tripDates(trip).map((date) => {
    const matching = expenses.filter((e) => expenseDay(trip, e) === date)
    const row = { date, total: totals(trip, matching).home } as DayTotal
    for (const { category, home } of byCategory(trip, matching)) row[category] = home
    return row
  })

export interface WalletBalance {
  wallet: Wallet
  /** Spent, in the wallet's own currency. */
  spent: number
  remaining: number | null
  spentHome: number
}

/** A stand-in for a wallet expenses still use but the trip no longer lists. */
const removedWallet = (trip: Trip, id: string): Wallet => ({
  id,
  label: id,
  shortLabel: id,
  currency: trip.homeCurrency,
  opening: null,
  owner: null,
})

export const walletBalances = (trip: Trip, expenses: readonly Expense[]): WalletBalance[] => {
  const known = trip.wallets.map((w) => w.id)
  const removed = orphanIds(
    known,
    expenses.map((e) => e.paidFrom),
  )
  return [...trip.wallets, ...removed.map((id) => removedWallet(trip, id))].map((wallet) => {
    const matching = expenses.filter((e) => e.paidFrom === wallet.id)
    const spentHome = round2(matching.reduce((sum, e) => sum + expenseHome(trip, e), 0))
    const spent = round2(
      matching
        .filter((e) => hasRate(trip, e.currency))
        .reduce((sum, e) => sum + convert(trip, e.amount, e.currency, wallet.currency), 0),
    )
    const remaining = wallet.opening === null ? null : round2(wallet.opening - spent)
    return {
      wallet,
      spent: wallet.currency === trip.homeCurrency ? spentHome : spent,
      remaining,
      spentHome,
    }
  })
}

export interface PersonTotal {
  person: string
  paidHome: number
  loggedCount: number
}

/** Who paid (from their own wallet) and who logged, per person. */
export const byPerson = (trip: Trip, expenses: readonly Expense[]): PersonTotal[] =>
  trip.people.map(({ id }) => {
    const own = new Set(trip.wallets.filter((w) => w.owner === id).map((w) => w.id))
    return {
      person: id,
      paidHome: totals(
        trip,
        expenses.filter((e) => own.has(e.paidFrom)),
      ).home,
      loggedCount: expenses.filter((e) => e.loggedBy === id).length,
    }
  })

/** Cash out of pocket: spend from wallets with a fixed opening pot, in `currency`. */
export const cashSpent = (trip: Trip, expenses: readonly Expense[], currency: string): number =>
  round2(
    walletBalances(trip, expenses)
      .filter((w) => w.wallet.opening !== null)
      .reduce((sum, w) => sum + convert(trip, w.spent, w.wallet.currency, currency), 0),
  )

/** Cash out of pocket in the trip's main currency. */
export const cashSpentMain = (trip: Trip, expenses: readonly Expense[]): number =>
  cashSpent(trip, expenses, mainCurrency(trip))
