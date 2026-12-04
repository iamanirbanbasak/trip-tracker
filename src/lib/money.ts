import type { Expense } from './expense'
import type { Trip } from './trip/schema'

export class UnknownCurrencyError extends Error {
  constructor(code: string) {
    super(`This trip has no rate for ${code}`)
    this.name = 'UnknownCurrencyError'
  }
}

/** Home-currency units per 1 unit of `code`, at the rate the money was bought. */
export const rateToHome = (trip: Trip, code: string): number => {
  const currency = trip.currencies.find((c) => c.code === code)
  if (!currency) throw new UnknownCurrencyError(code)
  return currency.rateToHome
}

/** Whether the trip has a rate for `code`; stored spends can outlive a removed currency. */
export const hasRate = (trip: Trip, code: string): boolean =>
  trip.currencies.some((c) => c.code === code)

/** Convert between any two trip currencies via the home currency. */
export const convert = (trip: Trip, amount: number, from: string, to: string): number =>
  (amount * rateToHome(trip, from)) / rateToHome(trip, to)

export const toHome = (trip: Trip, amount: number, from: string): number =>
  convert(trip, amount, from, trip.homeCurrency)

/** The currency most spends are in: the first one you can log a spend in. */
export const mainCurrency = (trip: Trip): string =>
  trip.currencies.find((c) => c.entry)?.code ?? trip.homeCurrency

/**
 * What the expense cost in the home currency at the rate the cash was bought.
 * A zero-forex card converts at the same rate (its bill uses the card network's
 * daily rate, which can differ slightly). A spend in a currency the trip no
 * longer has a rate for counts as nothing, so summaries never crash on it.
 */
export const expenseHome = (trip: Trip, e: Pick<Expense, 'amount' | 'currency'>): number =>
  hasRate(trip, e.currency) ? toHome(trip, e.amount, e.currency) : 0

/** Expense value in the trip's main currency (0 when the trip has no rate for it). */
export const expenseMain = (trip: Trip, e: Pick<Expense, 'amount' | 'currency'>): number =>
  hasRate(trip, e.currency) ? convert(trip, e.amount, e.currency, mainCurrency(trip)) : 0

const symbols = new Map<string, string>()

/** `฿`, `₹`, `$`, `€`… for any ISO 4217 code; the code itself if the runtime has none. */
export const currencySymbol = (code: string): string => {
  const cached = symbols.get(code)
  if (cached) return cached
  const part = new Intl.NumberFormat('en', {
    style: 'currency',
    currency: code,
    currencyDisplay: 'narrowSymbol',
  })
    .formatToParts(0)
    .find((p) => p.type === 'currency')?.value
  const symbol = part ?? code
  symbols.set(code, symbol)
  return symbol
}

const minorDigitsCache = new Map<string, number>()

/** Decimal places a currency normally uses: 2 for most, 0 for JPY, KRW, VND… */
const minorDigits = (currency: string): number => {
  const cached = minorDigitsCache.get(currency)
  if (cached !== undefined) return cached
  let digits = 2
  try {
    digits =
      new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
        .maximumFractionDigits ?? 2
  } catch (error: unknown) {
    // Not an ISO code the runtime knows: show it with two decimals.
    if (!(error instanceof RangeError)) throw error
  }
  minorDigitsCache.set(currency, digits)
  return digits
}

const formatters = new Map<string, Intl.NumberFormat>()

/** Indian grouping (1,23,456) for INR; the international style (123,456) for the rest. */
const formatter = (currency: string, digits: number): Intl.NumberFormat => {
  const key = `${currency}:${digits}`
  const cached = formatters.get(key)
  if (cached) return cached
  const created = new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  formatters.set(key, created)
  return created
}

/** `฿1,250`, `₹3,562.50`, `$40`, `¥1,235`. Whole numbers drop the decimals. */
export const formatMoney = (
  amount: number,
  currency: string,
  opts: { decimals?: 'auto' | 0 | 2 } = {},
): string => {
  const { decimals = 'auto' } = opts
  const most = minorDigits(currency)
  const scale = 10 ** most
  const rounded = Math.round(amount * scale) / scale
  const wanted = decimals === 'auto' ? (Number.isInteger(rounded) ? 0 : 2) : decimals
  const digits = Math.min(wanted, most)
  const sign = rounded < 0 ? '−' : ''
  return `${sign}${currencySymbol(currency)}${formatter(currency, digits).format(Math.abs(rounded))}`
}

/** Rounded home-currency amount for summaries: `₹12,340`. */
export const formatHome = (trip: Trip, amount: number): string =>
  formatMoney(Math.round(amount), trip.homeCurrency)
