import { CATEGORY_DEFAULTS } from '../trip-config'
import type { Trip, Wallet } from './schema'

/**
 * A short readable id from a label (`'Asha Rao'` → `'asha-rao'`), numbered on a
 * clash (`'asha-rao-2'`), so ids in a trip stay unique and stable when renamed.
 */
export const slugId = (label: string, taken: readonly string[]): string => {
  const base =
    label
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'x'
  if (!taken.includes(base)) return base
  let n = 2
  while (taken.includes(`${base}-${n}`)) n += 1
  return `${base}-${n}`
}

/** The currency most spends will be in: the first loggable one, else home. */
const mainLoggable = (trip: Pick<Trip, 'currencies' | 'homeCurrency'>): string =>
  trip.currencies.find((c) => c.entry)?.code ?? trip.homeCurrency

/**
 * One cash pot per traveller in the main loggable currency (its opening amount
 * left for the traveller to fill in), plus a shared card billed at home.
 */
export const defaultWallets = (
  trip: Pick<Trip, 'people' | 'currencies' | 'homeCurrency'>,
): Wallet[] => {
  const main = mainLoggable(trip)
  const cash: Wallet[] = trip.people.map((p) => ({
    id: `${p.id}-cash`,
    label: `${p.name}'s cash`,
    shortLabel: `${p.name} cash`,
    currency: main,
    opening: null,
    owner: p.id,
  }))
  const card: Wallet = {
    id: 'card',
    label: 'Card',
    shortLabel: 'Card',
    currency: trip.homeCurrency,
    ...(main !== trip.homeCurrency ? { entryCurrency: main } : {}),
    opening: null,
    owner: null,
  }
  return [...cash, card]
}

export interface BlankTripInput {
  name: string
  homeTimeZone: string
  homeCurrency: string
  travellerName: string
  /** `YYYY-MM-DD`. */
  startDate: string
}

/** A valid one-day trip to start editing from. */
export const blankTrip = (input: BlankTripInput): Trip => {
  const people = [{ id: slugId(input.travellerName, []), name: input.travellerName.trim() }]
  const currencies = [{ code: input.homeCurrency, rateToHome: 1, entry: true }]
  return {
    schemaVersion: 1,
    name: input.name.trim(),
    homeTimeZone: input.homeTimeZone,
    homeCurrency: input.homeCurrency,
    zoneNames: {},
    people,
    currencies,
    wallets: defaultWallets({ people, currencies, homeCurrency: input.homeCurrency }),
    categories: CATEGORY_DEFAULTS.map((c) => ({ ...c })),
    legs: [],
    days: [
      {
        date: input.startDate,
        title: 'Day 1',
        place: 'Home',
        timeZone: input.homeTimeZone,
        items: [],
      },
    ],
    stays: [],
    countryCodes: [],
  }
}
