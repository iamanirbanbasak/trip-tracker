import type { Expense } from '../expense'
import type { Trip } from './schema'

/** The ids stored expenses use: those can be renamed in a trip but not removed. */
export interface LockedIds {
  currencies: string[]
  categories: string[]
  wallets: string[]
  people: string[]
}

const distinct = (values: readonly string[]): string[] => [...new Set(values)]

export const usedIds = (
  expenses: readonly Pick<Expense, 'currency' | 'category' | 'paidFrom' | 'loggedBy'>[],
): LockedIds => ({
  currencies: distinct(expenses.map((e) => e.currency)),
  categories: distinct(expenses.map((e) => e.category)),
  wallets: distinct(expenses.map((e) => e.paidFrom)),
  people: distinct(expenses.map((e) => e.loggedBy)),
})

/** What an edited trip would drop that expenses still use, e.g. `wallet "ravi"`. */
export const idsStillInUse = (
  trip: Trip,
  expenses: readonly Pick<Expense, 'currency' | 'category' | 'paidFrom' | 'loggedBy'>[],
): string[] => {
  const used = usedIds(expenses)
  const have = {
    currency: new Set(trip.currencies.map((c) => c.code)),
    category: new Set(trip.categories.map((c) => c.id)),
    wallet: new Set(trip.wallets.map((w) => w.id)),
    person: new Set(trip.people.map((p) => p.id)),
  }
  return [
    ...used.currencies.filter((id) => !have.currency.has(id)).map((id) => `currency "${id}"`),
    ...used.categories.filter((id) => !have.category.has(id)).map((id) => `category "${id}"`),
    ...used.wallets.filter((id) => !have.wallet.has(id)).map((id) => `wallet "${id}"`),
    ...used.people.filter((id) => !have.person.has(id)).map((id) => `person "${id}"`),
  ]
}
