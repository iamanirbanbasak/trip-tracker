import { describe, expect, it } from 'vitest'

import { makeExpense } from '../../../test/factories'
import { thailandTrip } from '../../../test/trips'
import { idsStillInUse, usedIds } from './in-use'

const spends = [
  makeExpense({ currency: 'THB', category: 'food', paidFrom: 'asha', loggedBy: 'asha' }),
  makeExpense({ currency: 'USD', category: 'food', paidFrom: 'reserve', loggedBy: 'ravi' }),
]

describe('usedIds', () => {
  it('collects each id expenses use, once', () => {
    expect(usedIds(spends)).toEqual({
      currencies: ['THB', 'USD'],
      categories: ['food'],
      wallets: ['asha', 'reserve'],
      people: ['asha', 'ravi'],
    })
  })
})

describe('idsStillInUse', () => {
  it('names what an edited trip would drop', () => {
    const edited = {
      ...thailandTrip,
      wallets: thailandTrip.wallets.filter((w) => w.id !== 'reserve'),
    }
    expect(idsStillInUse(edited, spends)).toEqual(['wallet "reserve"'])
    expect(idsStillInUse(thailandTrip, spends)).toEqual([])
  })
})
