import { describe, expect, it } from 'vitest'

import { makeExpense } from '../../test/factories'
import { thailandTrip as trip, threeZoneTrip } from '../../test/trips'
import {
  byCategory,
  byDay,
  byPerson,
  cashSpent,
  cashSpentMain,
  expenseDay,
  totals,
  walletBalances,
} from './stats'
import type { Trip } from './trip/schema'

describe('expenseDay', () => {
  it('buckets late-night Thai spends on the Thai date, not the UTC date', () => {
    // 23:30 in Bangkok on 24 Nov is 16:30 UTC.
    expect(expenseDay(trip, { spentAt: '2026-11-24T16:30:00.000Z' })).toBe('2026-11-24')
  })

  it('rolls past midnight Bangkok into the next trip day', () => {
    expect(expenseDay(trip, { spentAt: '2026-11-24T17:30:00.000Z' })).toBe('2026-11-25')
  })

  it('uses India time until you land in Bangkok', () => {
    // 23:00 IST on 22 Nov = 00:30 Bangkok on 23 Nov, but you are still at CCU.
    expect(expenseDay(trip, { spentAt: '2026-11-22T17:30:00.000Z' })).toBe('2026-11-22')
  })

  it('uses India time again after landing in Kolkata', () => {
    // 23:55 IST on 2 Dec is already 3 Dec in Bangkok; it stays on the last day.
    expect(expenseDay(trip, { spentAt: '2026-12-02T18:25:00.000Z' })).toBe('2026-12-02')
  })

  it('clamps spends outside the trip into the first or last day', () => {
    expect(expenseDay(trip, { spentAt: '2026-11-15T06:00:00.000Z' })).toBe('2026-11-22')
    expect(expenseDay(trip, { spentAt: '2026-12-10T06:00:00.000Z' })).toBe('2026-12-02')
  })
})

describe('walletBalances', () => {
  it('draws each person’s baht down separately', () => {
    const balances = walletBalances(trip, [
      makeExpense({ amount: 300, paidFrom: 'asha' }),
      makeExpense({ amount: 150, paidFrom: 'ravi' }),
      makeExpense({ amount: 50, paidFrom: 'asha' }),
    ])
    const asha = balances.find((b) => b.wallet.id === 'asha')
    const ravi = balances.find((b) => b.wallet.id === 'ravi')
    expect(asha?.remaining).toBe(9_650)
    expect(ravi?.remaining).toBe(9_850)
  })

  it('converts baht spent from the USD reserve into dollars', () => {
    const reserve = walletBalances(trip, [
      makeExpense({ amount: (94.55 / 2.85) * 10, currency: 'THB', paidFrom: 'reserve' }),
    ]).find((b) => b.wallet.id === 'reserve')
    expect(reserve?.spent).toBeCloseTo(10)
    expect(reserve?.remaining).toBeCloseTo(600)
  })

  it('tracks card spend in the home currency with no balance and no markup', () => {
    const card = walletBalances(trip, [
      makeExpense({ amount: 100, currency: 'THB', paidFrom: 'card' }),
    ]).find((b) => b.wallet.id === 'card')
    expect(card?.remaining).toBeNull()
    expect(card?.spent).toBe(285)
  })
})

describe('aggregations', () => {
  const expenses = [
    makeExpense({ amount: 100, category: 'food', loggedBy: 'asha' }),
    makeExpense({ amount: 200, category: 'transport', paidFrom: 'ravi', loggedBy: 'ravi' }),
    makeExpense({ amount: 50, category: 'food', spentAt: '2026-11-26T05:00:00.000Z' }),
  ]

  it('totals the home and main currencies', () => {
    expect(totals(trip, expenses)).toEqual({ home: 997.5, main: 350, count: 3 })
  })

  it('keeps every category in fixed order', () => {
    const rows = byCategory(trip, expenses)
    expect(rows.map((r) => r.category)).toEqual([
      'food',
      'transport',
      'stay',
      'activities',
      'shopping',
      'data',
      'misc',
    ])
    expect(rows[0]).toEqual({ category: 'food', home: 427.5, count: 2 })
  })

  it('splits each day by category', () => {
    const days = byDay(trip, expenses)
    expect(days).toHaveLength(11)
    const day24 = days.find((d) => d.date === '2026-11-24')
    expect(day24?.total).toBe(855)
    expect(day24?.food).toBe(285)
    expect(day24?.transport).toBe(570)
  })

  it('separates who paid from who logged', () => {
    expect(byPerson(trip, expenses)).toEqual([
      { person: 'asha', paidHome: 427.5, loggedCount: 2 },
      { person: 'ravi', paidHome: 570, loggedCount: 1 },
    ])
  })

  it('counts cash spent from wallets with a fixed pot, in the main currency', () => {
    const withCard = [...expenses, makeExpense({ amount: 999, paidFrom: 'card' })]
    expect(cashSpentMain(trip, withCard)).toBe(350)
  })
})

describe('a home-currency-only trip', () => {
  const domestic: Trip = {
    ...threeZoneTrip,
    currencies: [{ code: 'GBP', rateToHome: 1, entry: true }],
    wallets: [
      {
        id: 'card',
        label: 'Card',
        shortLabel: 'Card',
        currency: 'GBP',
        opening: null,
        owner: null,
      },
    ],
  }
  const spends = [
    makeExpense({
      amount: 12,
      currency: 'GBP',
      category: 'food',
      paidFrom: 'card',
      loggedBy: 'sam',
      spentAt: '2026-03-28T12:00:00.000Z',
    }),
  ]

  it('has no cash to count and no balances to run down', () => {
    expect(cashSpentMain(domestic, spends)).toBe(0)
    expect(walletBalances(domestic, spends).every((w) => w.remaining === null)).toBe(true)
  })

  it('never produces NaN in the totals', () => {
    const t = totals(domestic, spends)
    expect(t).toEqual({ home: 12, main: 12, count: 1 })
    expect(Object.values(t).some(Number.isNaN)).toBe(false)
  })
})

describe('stored expenses that no longer match the trip', () => {
  const orphans = [
    makeExpense({ amount: 100 }),
    makeExpense({ amount: 10, currency: 'EUR' }),
    makeExpense({ amount: 50, category: 'gone', paidFrom: 'old-wallet' }),
  ]

  it('never throws on a currency the trip has no rate for, and leaves it out of totals', () => {
    expect(() => totals(trip, orphans)).not.toThrow()
    expect(totals(trip, orphans)).toEqual({ home: 427.5, main: 150, count: 3 })
    expect(() => byDay(trip, orphans)).not.toThrow()
  })

  it('keeps spend in a removed category in its own bucket', () => {
    const rows = byCategory(trip, orphans)
    expect(rows.find((r) => r.category === 'gone')).toEqual({
      category: 'gone',
      home: 142.5,
      count: 1,
    })
    const day = byDay(trip, orphans).find((d) => d.date === '2026-11-24')
    expect(day?.gone).toBe(142.5)
  })

  it('keeps spend from a removed wallet in its own row', () => {
    const row = walletBalances(trip, orphans).find((w) => w.wallet.id === 'old-wallet')
    expect(row?.spentHome).toBe(142.5)
    expect(row?.remaining).toBeNull()
  })
})

describe('cashSpent', () => {
  it('reports cash out of pocket in the currency the budget is set in', () => {
    const spends = [
      makeExpense({
        amount: 100,
        currency: 'EUR',
        category: 'food',
        paidFrom: 'cash-eur',
        loggedBy: 'sam',
        spentAt: '2026-03-30T12:00:00.000Z',
      }),
    ]
    expect(cashSpent(threeZoneTrip, spends, 'GBP')).toBe(86)
    expect(cashSpent(threeZoneTrip, spends, 'EUR')).toBe(100)
  })
})
