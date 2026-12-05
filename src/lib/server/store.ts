import 'server-only'

import { randomUUID } from 'node:crypto'

import type { Expense, ExpenseInput } from '../expense'
import { neonSql, stmt, withLock, type SqlTag } from './sql'

export class ExpenseNotFoundError extends Error {
  constructor(id: string) {
    super(`Expense ${id} not found`)
    this.name = 'ExpenseNotFoundError'
  }
}

export class StorageNotConfiguredError extends Error {
  constructor() {
    super(
      'No database configured. Add a Neon Postgres database to the Vercel project ' +
        '(it sets DATABASE_URL), then redeploy.',
    )
    this.name = 'StorageNotConfiguredError'
  }
}

/** Expenses of one trip at a time; every call is scoped by `tripId`. */
export interface ExpenseStore {
  list(tripId: string): Promise<Expense[]>
  /**
   * Like `create`, but null when the trip already holds `max` expenses. Atomic, so
   * parallel requests can't overshoot; a repeat of a saved id is never refused.
   */
  createCapped(
    tripId: string,
    input: ExpenseInput,
    id: string,
    max: number,
  ): Promise<Expense | null>
  /** Idempotent when `id` is given: a repeat in the same trip returns the stored row. */
  create(tripId: string, input: ExpenseInput, id?: string): Promise<Expense>
  update(tripId: string, id: string, input: ExpenseInput): Promise<Expense>
  remove(tripId: string, id: string): Promise<void>
}

interface ExpenseRow {
  id: string
  amount: number | string
  currency: string
  category: string
  paid_from: string
  logged_by: string
  note: string
  spent_at: Date | string
  created_at: Date | string
  updated_at: Date | string
}

const iso = (value: Date | string): string => new Date(value).toISOString()

const fromRow = (row: ExpenseRow): Expense => ({
  id: row.id,
  amount: Number(row.amount),
  currency: row.currency,
  category: row.category,
  paidFrom: row.paid_from,
  loggedBy: row.logged_by,
  note: row.note,
  spentAt: iso(row.spent_at),
  createdAt: iso(row.created_at),
  updatedAt: iso(row.updated_at),
})

export const createSqlExpenseStore = (sql: SqlTag): ExpenseStore => ({
  async list(tripId) {
    const rows = await sql<ExpenseRow>`
      SELECT * FROM expenses WHERE trip_id = ${tripId} ORDER BY spent_at DESC`
    return rows.map(fromRow)
  },

  async createCapped(tripId, input, id, max) {
    const now = new Date().toISOString()
    const inserted = await withLock<ExpenseRow>(
      sql,
      `expenses:${tripId}`,
      stmt`
        INSERT INTO expenses
          (id, trip_id, amount, currency, category, paid_from, logged_by, note,
           spent_at, created_at, updated_at)
        SELECT ${id}::text, ${tripId}::text, ${input.amount}::double precision,
          ${input.currency}::text, ${input.category}::text, ${input.paidFrom}::text,
          ${input.loggedBy}::text, ${input.note}::text, ${input.spentAt}::timestamptz,
          ${now}::timestamptz, ${now}::timestamptz
        WHERE (SELECT count(*) FROM expenses WHERE trip_id = ${tripId}) < ${max}
        ON CONFLICT (id) DO NOTHING
        RETURNING *`,
    )
    if (inserted.length > 0) return fromRow(inserted[0])
    // A retry of a save that already landed, an id taken in another trip, or a full trip.
    const rows = await sql<ExpenseRow & { same_trip: boolean }>`
      SELECT *, trip_id = ${tripId} AS same_trip FROM expenses WHERE id = ${id}`
    if (rows.length === 0) return null
    if (!rows[0].same_trip) throw new ExpenseNotFoundError(id)
    return fromRow(rows[0])
  },

  async create(tripId, input, id = randomUUID()) {
    const now = new Date().toISOString()
    const inserted = await sql<ExpenseRow>`
      INSERT INTO expenses
        (id, trip_id, amount, currency, category, paid_from, logged_by, note,
         spent_at, created_at, updated_at)
      VALUES
        (${id}, ${tripId}, ${input.amount}, ${input.currency}, ${input.category},
         ${input.paidFrom}, ${input.loggedBy}, ${input.note}, ${input.spentAt}, ${now}, ${now})
      ON CONFLICT (id) DO NOTHING
      RETURNING *`
    if (inserted.length > 0) return fromRow(inserted[0])
    // A retry of a save that already landed. An id taken in another trip stays hidden.
    const rows = await sql<ExpenseRow>`
      SELECT * FROM expenses WHERE id = ${id} AND trip_id = ${tripId}`
    if (rows.length === 0) throw new ExpenseNotFoundError(id)
    return fromRow(rows[0])
  },

  async update(tripId, id, input) {
    const rows = await sql<ExpenseRow>`
      UPDATE expenses SET
        amount = ${input.amount}, currency = ${input.currency},
        category = ${input.category}, paid_from = ${input.paidFrom},
        logged_by = ${input.loggedBy}, note = ${input.note},
        spent_at = ${input.spentAt}, updated_at = ${new Date().toISOString()}
      WHERE id = ${id} AND trip_id = ${tripId}
      RETURNING *`
    if (rows.length === 0) throw new ExpenseNotFoundError(id)
    return fromRow(rows[0])
  },

  async remove(tripId, id) {
    const rows = await sql`
      DELETE FROM expenses WHERE id = ${id} AND trip_id = ${tripId} RETURNING id`
    if (rows.length === 0) throw new ExpenseNotFoundError(id)
  },
})

let shared: SqlTag | null = null

/** The production database connection; there is no file fallback any more. */
export const getSql = (): SqlTag => {
  if (shared) return shared
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL
  if (!url) throw new StorageNotConfiguredError()
  shared = neonSql(url)
  return shared
}
