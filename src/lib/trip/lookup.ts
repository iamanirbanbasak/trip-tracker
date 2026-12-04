import type { Trip } from './schema'

/**
 * Display lookups by id. Stored expenses can outlive an id in the trip (an
 * edited category, a removed wallet), so each falls back instead of throwing.
 */

const FALLBACK_SLOT = 8

export const personName = (trip: Trip, id: string): string =>
  trip.people.find((p) => p.id === id)?.name ?? id

export const categoryLabel = (trip: Trip, id: string): string =>
  trip.categories.find((c) => c.id === id)?.label ?? id

export const categorySlot = (trip: Trip, id: string): number =>
  trip.categories.find((c) => c.id === id)?.slot ?? FALLBACK_SLOT

export const walletShortLabel = (trip: Trip, id: string): string =>
  trip.wallets.find((w) => w.id === id)?.shortLabel ?? id

/** The currency the expense form starts on when this wallet is picked. */
export const walletEntryCurrency = (trip: Trip, id: string): string => {
  const wallet = trip.wallets.find((w) => w.id === id)
  if (!wallet) return trip.currencies.find((c) => c.entry)?.code ?? trip.homeCurrency
  return wallet.entryCurrency ?? wallet.currency
}
