import { z } from 'zod'

/**
 * A whole trip as one document: itinerary, stays, travellers, money. Everything
 * the app used to compile in as constants now comes from a value of this shape.
 */

/** A real calendar date written `YYYY-MM-DD` (so not `2026-02-30`). */
export const isCalendarDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

const isoDate = z.string().refine(isCalendarDate, 'Use a real date written YYYY-MM-DD')
const currencyCode = z.string().regex(/^[A-Z]{3}$/, 'Use a 3-letter ISO 4217 code')
const id = z.string().trim().min(1).max(64)

/** True when the runtime knows the IANA zone (aliases such as `Asia/Calcutta` included). */
export const isValidTimeZone = (zone: string): boolean => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch (error: unknown) {
    // An unknown zone is an expected validation failure, reported through the schema.
    if (error instanceof RangeError) return false
    throw error
  }
}

const timeZone = z.string().refine(isValidTimeZone, 'Unknown time zone')

const personSchema = z.object({ id, name: z.string().trim().min(1) })

const currencySchema = z.object({
  code: currencyCode,
  /** Home-currency units per 1 unit of this currency, at the rate the money was bought. */
  rateToHome: z.number().positive(),
  /** Whether a spend can be logged in it. */
  entry: z.boolean(),
})

const walletSchema = z.object({
  id,
  label: z.string().trim().min(1),
  shortLabel: z.string().trim().min(1),
  currency: currencyCode,
  /** Currency the expense form starts on for this wallet; defaults to `currency`. */
  entryCurrency: currencyCode.optional(),
  /** Opening balance in `currency`; null means no fixed pot (e.g. a card). */
  opening: z.number().positive().nullable(),
  owner: id.nullable(),
  /** Shown as a tip when this wallet is picked. */
  note: z.string().optional(),
})

const categorySchema = z.object({
  id,
  label: z.string().trim().min(1),
  /** Fixed categorical colour slot (1-based); colour follows the category, never its rank. */
  slot: z.number().int().min(1).max(8),
})

const legSchema = z.object({
  kind: z.enum(['flight', 'train', 'bus', 'ferry', 'other']),
  label: z.string().trim().min(1),
  from: z.string().trim().min(1),
  to: z.string().trim().min(1),
  departAt: z.iso.datetime({ offset: true }),
  departZone: timeZone,
  arriveAt: z.iso.datetime({ offset: true }),
  arriveZone: timeZone,
  note: z.string().optional(),
})

const planItemSchema = z.object({
  /** What the itinerary prints: `07:30`, `~11:00`, `Evening`, `09:00–14:30`. */
  label: z.string().trim().min(1),
  /** Approximate start, minutes after local midnight; used for ordering and "now". */
  at: z.number().int().min(0).max(1439),
  text: z.string().trim().min(1),
  /** Wall-clock zone for this item when it differs from the day's zone. */
  timeZone: timeZone.optional(),
})

const daySchema = z.object({
  date: isoDate,
  title: z.string().trim().min(1),
  place: z.string().trim().min(1),
  timeZone,
  /** ISO 3166 two-letter code of the country you're in that day; picks Nearby's tips. */
  countryCode: z
    .string()
    .regex(/^[A-Z]{2}$/, 'Use a 2-letter code such as TH')
    .optional(),
  items: z.array(planItemSchema),
})

const staySchema = z.object({
  id,
  name: z.string().trim().min(1),
  area: z.string(),
  address: z.string().trim().min(1),
  /** Trip dates you sleep there (the night *of* each date). */
  nights: z.array(isoDate).min(1),
  checkIn: z.string(),
  checkOut: z.string(),
  /** The date you leave. */
  checkOutDate: isoDate,
  phone: z.string().optional(),
  room: z.string(),
  perks: z.string(),
  watchOut: z.string(),
})

const budgetSchema = z.object({
  low: z.number().nonnegative(),
  high: z.number().nonnegative(),
  currency: currencyCode,
})

const duplicates = (values: readonly string[]): string[] =>
  values.filter((value, index) => values.indexOf(value) !== index)

export interface CrossIssue {
  message: string
  path: (string | number)[]
}

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null
const recs = (v: unknown): Rec[] => (Array.isArray(v) ? v.filter(isRec) : [])
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)

/**
 * Rules that span fields: unique ids, references between lists, day order.
 * Written defensively so they can also run on a half-finished draft, and so
 * the editor can show them next to field errors instead of only after them.
 */
export const tripCrossIssues = (draft: unknown): CrossIssue[] => {
  if (!isRec(draft)) return []
  const out: CrossIssue[] = []
  const issue = (message: string, path: (string | number)[]) => out.push({ message, path })
  const people = recs(draft.people)
  const currencies = recs(draft.currencies)
  const wallets = recs(draft.wallets)
  const days = recs(draft.days)
  const stays = recs(draft.stays)

  const lists: [string, (string | undefined)[]][] = [
    ['people', people.map((p) => str(p.id))],
    ['currencies', currencies.map((c) => str(c.code))],
    ['wallets', wallets.map((w) => str(w.id))],
    ['categories', recs(draft.categories).map((c) => str(c.id))],
    ['stays', stays.map((s) => str(s.id))],
  ]
  for (const [list, ids] of lists) {
    const present = ids.filter((id): id is string => Boolean(id))
    for (const dup of new Set(duplicates(present))) issue(`${dup} is listed twice`, [list])
  }

  const home = currencies.find((c) => c.code === draft.homeCurrency)
  if (!home) issue('The home currency must be listed', ['currencies'])
  else if (home.rateToHome !== 1) issue('The home currency rate must be 1', ['currencies'])

  const personIds = new Set(people.map((p) => p.id))
  const codes = new Set(currencies.map((c) => c.code))
  const entry = new Set(currencies.filter((c) => c.entry === true).map((c) => c.code))
  if (currencies.length > 0 && entry.size === 0) {
    issue('At least one currency must be loggable', ['currencies'])
  }
  wallets.forEach((w, i) => {
    if (w.owner != null && !personIds.has(w.owner)) issue('Unknown owner', ['wallets', i, 'owner'])
    if (!codes.has(w.currency)) issue('Unknown currency', ['wallets', i, 'currency'])
    if (w.entryCurrency !== undefined && !codes.has(w.entryCurrency)) {
      issue('Unknown currency', ['wallets', i, 'entryCurrency'])
    }
    const starts = w.entryCurrency ?? w.currency
    if (entry.size > 0 && !entry.has(starts)) {
      issue(`Spends can't be logged in ${String(starts)}; pick another "spends start in"`, [
        'wallets',
        i,
      ])
    }
  })
  if (isRec(draft.budget) && !codes.has(draft.budget.currency)) {
    issue('Unknown currency', ['budget', 'currency'])
  }

  if (isRec(draft.zoneNames)) {
    for (const zone of Object.keys(draft.zoneNames)) {
      if (!isValidTimeZone(zone)) issue(`Unknown time zone "${zone}"`, ['zoneNames'])
    }
  }

  days.forEach((day, i) => {
    const prev = days[i - 1]
    if (
      i > 0 &&
      typeof day.date === 'string' &&
      typeof prev.date === 'string' &&
      day.date <= prev.date
    ) {
      issue('Days must be in date order, without repeats', ['days', i, 'date'])
    }
  })

  const dates = new Set(days.map((d) => d.date))
  stays.forEach((stay, i) => {
    const nights = Array.isArray(stay.nights) ? stay.nights : []
    nights.forEach((night, j) => {
      if (!dates.has(night)) issue('Night is not a trip day', ['stays', i, 'nights', j])
    })
  })
  return out
}

export const tripSchema = z
  .object({
    schemaVersion: z.literal(1),
    name: z.string().trim().min(1).max(80),
    homeTimeZone: timeZone,
    homeCurrency: currencyCode,
    /** Friendly names for zones, e.g. `{ 'Europe/Paris': 'Paris' }` → "Paris time". */
    zoneNames: z.record(z.string(), z.string()).default({}),
    people: z.array(personSchema).min(1),
    currencies: z.array(currencySchema).min(1),
    wallets: z.array(walletSchema).min(1),
    categories: z.array(categorySchema).min(1),
    legs: z.array(legSchema),
    days: z.array(daySchema).min(1),
    stays: z.array(staySchema),
    budget: budgetSchema.optional(),
    countryCodes: z.array(z.string().regex(/^[A-Z]{2}$/, 'Use 2-letter codes such as TH')),
  })
  .superRefine((trip, ctx) => {
    for (const { message, path } of tripCrossIssues(trip)) {
      ctx.addIssue({ code: 'custom', message, path })
    }
  })

export type Trip = z.infer<typeof tripSchema>
export type Person = Trip['people'][number]
export type TripCurrency = Trip['currencies'][number]
export type Wallet = Trip['wallets'][number]
export type Category = Trip['categories'][number]
export type Leg = Trip['legs'][number]
export type TripDay = Trip['days'][number]
export type PlanItem = TripDay['items'][number]
export type Stay = Trip['stays'][number]
