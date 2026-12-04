import { z } from 'zod'

import type { Trip } from './trip/schema'

/** One of the given ids; nothing is valid when the trip has none. */
const oneOf = (values: readonly string[]) =>
  values.length === 0 ? z.never() : z.enum([values[0], ...values.slice(1)])

/** Validation for a spend on this trip: every option comes from the trip itself. */
export const makeExpenseInputSchema = (trip: Trip) =>
  z.object({
    amount: z.number().positive().max(10_000_000),
    currency: oneOf(trip.currencies.filter((c) => c.entry).map((c) => c.code)),
    category: oneOf(trip.categories.map((c) => c.id)),
    paidFrom: oneOf(trip.wallets.map((w) => w.id)),
    loggedBy: oneOf(trip.people.map((p) => p.id)),
    note: z.string().trim().max(200).default(''),
    spentAt: z.iso.datetime({ offset: true }),
  })

/**
 * A new expense may carry an id made on the phone, so a save retried after a
 * dropped connection lands once instead of twice.
 */
export const makeCreateExpenseSchema = (trip: Trip) =>
  makeExpenseInputSchema(trip).extend({ id: z.uuid().optional() })

const FIELD_NAMES: Record<string, string> = {
  currency: 'currency',
  category: 'category',
  paidFrom: 'wallet',
  loggedBy: 'person',
}

/** One plain sentence for the first problem in a failed expense validation. */
export const expenseErrorMessage = (error: z.ZodError): string => {
  const field = String(error.issues[0]?.path[0] ?? '')
  if (field === 'amount') return 'Enter an amount above zero.'
  if (field === 'spentAt') return 'Pick a day and time.'
  if (field === 'note') return 'Keep the note under 200 characters.'
  const name = FIELD_NAMES[field]
  if (name) return `Pick a ${name} from this trip; the one saved earlier was removed.`
  return 'Check the expense details.'
}

export interface ExpenseInput {
  amount: number
  currency: string
  category: string
  paidFrom: string
  loggedBy: string
  note: string
  spentAt: string
}

export type CreateExpenseInput = ExpenseInput & { id?: string }

export interface Expense extends ExpenseInput {
  id: string
  createdAt: string
  updatedAt: string
}

/** An expense as this phone shows it: `pending` until the server has it. */
export interface LocalExpense extends Expense {
  pending?: boolean
}
