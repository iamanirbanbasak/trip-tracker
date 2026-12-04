import { describe, expect, it } from 'vitest'

import { thailandTrip as trip, threeZoneTrip } from '../../test/trips'
import { expenseErrorMessage, makeCreateExpenseSchema, makeExpenseInputSchema } from './expense'

const base = {
  amount: 120,
  currency: 'THB',
  category: 'food',
  paidFrom: 'ravi',
  loggedBy: 'ravi',
  note: '  Som tam  ',
  spentAt: '2026-11-25T19:00:00+07:00',
}

const schema = makeExpenseInputSchema(trip)

describe('makeExpenseInputSchema', () => {
  it('accepts baht and dollars and trims the note', () => {
    expect(schema.parse(base).note).toBe('Som tam')
    expect(schema.safeParse({ ...base, currency: 'USD' }).success).toBe(true)
    expect(schema.safeParse({ ...base, paidFrom: 'reserve' }).success).toBe(true)
  })

  it('rejects rupee entries: rupees are only ever a converted value', () => {
    expect(schema.safeParse({ ...base, currency: 'INR' }).success).toBe(false)
  })

  it('rejects zero, unknown wallets and timestamps without an offset', () => {
    expect(schema.safeParse({ ...base, amount: 0 }).success).toBe(false)
    expect(schema.safeParse({ ...base, paidFrom: 'hdfc' }).success).toBe(false)
    expect(schema.safeParse({ ...base, spentAt: '2026-11-25 19:00' }).success).toBe(false)
  })

  it("builds its options from another trip's lists", () => {
    const other = makeExpenseInputSchema(threeZoneTrip)
    const valid = { ...base, currency: 'EUR', category: 'fun', paidFrom: 'card', loggedBy: 'sam' }
    expect(other.safeParse(valid).success).toBe(true)
    expect(other.safeParse({ ...valid, currency: 'THB' }).success).toBe(false)
  })

  it('accepts an optional client id on create', () => {
    const create = makeCreateExpenseSchema(trip)
    const id = '6f1c2b8e-8f7a-4b8e-9c3d-2a1b0c9d8e7f'
    expect(create.parse({ ...base, id }).id).toBe(id)
  })
})

describe('expenseErrorMessage', () => {
  const messageFor = (input: object) => {
    const result = schema.safeParse(input)
    if (result.success) throw new Error('expected a validation failure')
    return expenseErrorMessage(result.error)
  }

  it('asks for an amount when the amount is wrong', () => {
    expect(messageFor({ ...base, amount: 0 })).toBe('Enter an amount above zero.')
  })

  it('names the field the trip no longer has', () => {
    expect(messageFor({ ...base, category: 'gone' })).toBe(
      'Pick a category from this trip; the one saved earlier was removed.',
    )
    expect(messageFor({ ...base, paidFrom: 'old' })).toBe(
      'Pick a wallet from this trip; the one saved earlier was removed.',
    )
  })
})
