import type { Expense } from '@/lib/expense'

let seq = 0

/** Build an expense with sensible defaults; override only what a test cares about. */
export const makeExpense = (overrides: Partial<Expense> = {}): Expense => {
  seq += 1
  return {
    id: `e${seq}`,
    amount: 100,
    currency: 'THB',
    category: 'food',
    paidFrom: 'asha',
    loggedBy: 'asha',
    note: '',
    spentAt: '2026-11-24T05:00:00.000Z',
    createdAt: '2026-11-24T05:00:00.000Z',
    updatedAt: '2026-11-24T05:00:00.000Z',
    ...overrides,
  }
}
