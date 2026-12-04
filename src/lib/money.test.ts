import { describe, expect, it } from 'vitest'

import { makeExpense } from '../../test/factories'
import { thailandTrip as trip, threeZoneTrip } from '../../test/trips'
import {
  convert,
  currencySymbol,
  expenseHome,
  expenseMain,
  formatHome,
  formatMoney,
  hasRate,
  mainCurrency,
  toHome,
  UnknownCurrencyError,
} from './money'

describe('currency conversion', () => {
  it('converts baht to rupees at 2.85', () => {
    expect(toHome(trip, 100, 'THB')).toBeCloseTo(285)
  })

  it('converts dollars to rupees at 94.55', () => {
    expect(toHome(trip, 610, 'USD')).toBeCloseTo(57_675.5)
  })

  it('converts dollars to baht through rupees', () => {
    expect(convert(trip, 1, 'USD', 'THB')).toBeCloseTo(33.175, 3)
  })

  it('leaves the home currency unchanged', () => {
    expect(toHome(trip, 500, 'INR')).toBe(500)
  })

  it('refuses a currency the trip does not use', () => {
    expect(() => toHome(trip, 1, 'EUR')).toThrow(UnknownCurrencyError)
  })

  it('picks the first entry currency as the main one', () => {
    expect(mainCurrency(trip)).toBe('THB')
    expect(mainCurrency(threeZoneTrip)).toBe('GBP')
  })
})

describe('expenseHome', () => {
  it('uses the plain rate for cash', () => {
    const e = makeExpense({ amount: 200, currency: 'THB', paidFrom: 'ravi' })
    expect(expenseHome(trip, e)).toBeCloseTo(570)
  })

  it('adds no markup to card spends (zero forex card)', () => {
    const card = expenseHome(trip, makeExpense({ amount: 1000, currency: 'THB', paidFrom: 'card' }))
    const cash = expenseHome(trip, makeExpense({ amount: 1000, currency: 'THB' }))
    expect(card).toBeCloseTo(2850)
    expect(card).toBe(cash)
  })

  it('reports dollar spends in the main currency at the implied cross rate', () => {
    const tenDollars = makeExpense({ amount: 10, currency: 'USD' })
    expect(expenseMain(trip, tenDollars)).toBeCloseTo(945.5 / 2.85)
  })
})

describe('formatMoney', () => {
  it('groups digits Indian-style and drops zero decimals', () => {
    expect(formatMoney(123456, 'INR')).toBe('₹1,23,456')
    expect(formatMoney(1250, 'THB')).toBe('฿1,250')
  })

  it('keeps two decimals for fractional amounts', () => {
    expect(formatMoney(998.5, 'INR')).toBe('₹998.50')
  })

  it('uses a true minus sign for negatives', () => {
    expect(formatMoney(-50, 'THB')).toBe('−฿50')
  })

  it('finds a symbol for any currency', () => {
    expect(currencySymbol('USD')).toBe('$')
    expect(currencySymbol('EUR')).toBe('€')
    expect(currencySymbol('GBP')).toBe('£')
  })

  it('formats in the home currency, rounded', () => {
    expect(formatHome(trip, 2849.6)).toBe('₹2,850')
  })
})

describe('display conversions', () => {
  it('price an unknown currency at nothing instead of throwing', () => {
    expect(expenseHome(trip, makeExpense({ amount: 10, currency: 'EUR' }))).toBe(0)
    expect(expenseMain(trip, makeExpense({ amount: 10, currency: 'EUR' }))).toBe(0)
    expect(hasRate(trip, 'EUR')).toBe(false)
    expect(hasRate(trip, 'THB')).toBe(true)
  })
})

describe('formatMoney in any currency', () => {
  it('groups digits the way each currency is usually written', () => {
    expect(formatMoney(123456, 'INR')).toBe('₹1,23,456')
    expect(formatMoney(123456, 'GBP')).toBe('£123,456')
    expect(formatMoney(1234567.5, 'EUR')).toBe('€1,234,567.50')
  })

  it('never shows decimals for currencies that have none', () => {
    expect(formatMoney(1234.56, 'JPY')).toBe('¥1,235')
    expect(formatMoney(1234.56, 'JPY', { decimals: 2 })).toBe('¥1,235')
    expect(formatMoney(25000.4, 'VND')).toBe('₫25,000')
  })
})
