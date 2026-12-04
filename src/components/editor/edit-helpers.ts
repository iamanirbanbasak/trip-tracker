import type { LockedIds } from '@/lib/trip/in-use'
import type { Trip } from '@/lib/trip/schema'

export type { LockedIds } from '@/lib/trip/in-use'

/** Each section edits the draft through one updater. */
export type UpdateTrip = (change: (trip: Trip) => Trip) => void

export const NO_LOCKS: LockedIds = { currencies: [], categories: [], wallets: [], people: [] }

/** A copy of `list` with item `index` changed. */
export const replaceAt = <T>(list: readonly T[], index: number, next: T): T[] =>
  list.map((item, i) => (i === index ? next : item))

export const removeAt = <T>(list: readonly T[], index: number): T[] =>
  list.filter((_, i) => i !== index)

export { datesBetween, minutesOf, nextDate } from '@/lib/trip/calendar'
