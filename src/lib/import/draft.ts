import { z } from 'zod'

/**
 * What an AI chat is asked to return: a loose trip that is easy to fill from a
 * PDF or a screenshot. Times are the local date and clock time written in the
 * itinerary plus their IANA zone; the app works out the instants itself.
 *
 * Deliberately no fields for passport numbers, PNRs or booking references.
 */

const text = z.string().trim()
const review = {
  /** True when the itinerary was unclear and this value is a guess. */
  needsReview: z
    .boolean()
    .optional()
    .describe('true when the itinerary was unclear and this is a guess'),
  /** The few words of the itinerary this came from, to help the person check. */
  sourceQuote: z
    .string()
    .transform((q) => q.slice(0, 200))
    .optional()
    .describe('A few words from the itinerary this came from'),
}

const item = z.object({
  /** `HH:MM` 24-hour, or null when the itinerary gives no clock time. */
  time: z
    .string()
    .nullable()
    .optional()
    .describe('24-hour HH:MM, or null when the itinerary gives no clock time'),
  /** What the itinerary shows instead of a time, e.g. "Evening", "~11:00". */
  label: text.optional().describe('What the itinerary shows instead of a time, e.g. "Evening"'),
  text: text.min(1),
  /** Only when this item's clock differs from its day's, e.g. a departure from home. */
  timeZone: z
    .string()
    .optional()
    .describe("IANA zone, only when this item's clock differs from its day's"),
  ...review,
})

const day = z.object({
  date: z.string(),
  title: text.optional(),
  place: text.optional(),
  timeZone: z.string().optional(),
  countryCode: z
    .string()
    .optional()
    .describe('ISO 3166 two-letter code of the country that day, e.g. TH'),
  items: z.array(item).default([]),
})

const leg = z.object({
  kind: z.enum(['flight', 'train', 'bus', 'ferry', 'other']).default('flight'),
  /** Flight or train number, e.g. "TV 101". */
  label: text.min(1),
  from: text.min(1),
  to: text.min(1),
  departDate: z.string(),
  departTime: z.string(),
  departTimeZone: z.string(),
  arriveDate: z.string(),
  arriveTime: z.string(),
  arriveTimeZone: z.string(),
  note: text.optional(),
  ...review,
})

const stay = z.object({
  name: text.min(1),
  address: text.min(1),
  area: text.optional(),
  /** Date of the first night slept there, `YYYY-MM-DD`. */
  firstNight: z.string(),
  /** Date of the last night slept there, `YYYY-MM-DD`. */
  lastNight: z.string(),
  checkIn: text.optional(),
  checkOut: text.optional(),
  room: text.optional(),
  phone: text.optional(),
  /** Anything worth knowing: perks, warnings. */
  notes: text.optional(),
  ...review,
})

export const tripDraftSchema = z.object({
  name: text.min(1),
  /** IANA zone where the travellers live, e.g. "Asia/Kolkata". */
  homeTimeZone: z
    .string()
    .optional()
    .describe('IANA zone where the travellers live, e.g. Asia/Kolkata'),
  /** ISO 4217 code of the travellers' home currency, e.g. "INR". */
  homeCurrency: z
    .string()
    .optional()
    .describe('ISO 4217 code of the travellers’ home currency, e.g. INR'),
  /** Other currencies they'll spend, e.g. ["THB", "USD"]. */
  spendCurrencies: z
    .array(z.string())
    .default([])
    .describe('ISO 4217 codes of other currencies they will spend, e.g. ["THB"]'),
  travellers: z.array(z.object({ name: text.min(1) })).default([]),
  /** ISO 3166 two-letter codes of the countries visited, e.g. ["TH"]. */
  countryCodes: z
    .array(z.string())
    .default([])
    .describe('ISO 3166 two-letter codes of the countries visited, e.g. ["TH"]'),
  days: z.array(day).min(1),
  legs: z.array(leg).default([]),
  stays: z.array(stay).default([]),
})

export type TripDraft = z.infer<typeof tripDraftSchema>
export type DraftDay = TripDraft['days'][number]
export type DraftLeg = TripDraft['legs'][number]
export type DraftStay = TripDraft['stays'][number]
