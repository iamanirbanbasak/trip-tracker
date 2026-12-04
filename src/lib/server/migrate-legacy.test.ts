import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { makeTestSql } from '../../../test/pglite'
import { thailandTrip } from '../../../test/trips'
import { runAppMigrations } from './migrate'
import { migrateLegacyTrip } from './migrate-legacy'
import type { SqlTag } from './sql'
import { createTripStore } from './trip-store'

const MIGRATIONS = path.resolve(import.meta.dirname, '../../../migrations')

let sql: SqlTag
let close: () => Promise<void>

const options = (apply: boolean) => ({
  trip: thailandTrip,
  owner: { email: 'Asha.R@gmail.com', personId: 'asha' },
  member: { email: 'ravi@gmail.com', personId: 'ravi' },
  apply,
})

const expenseIds = async () =>
  await sql<{ id: string; trip_id: string | null }>`SELECT id, trip_id FROM expenses ORDER BY id`

beforeEach(async () => {
  // Today's production shape: expenses without a trip. The real migrations run and
  // stop at the step that makes trip_id required, exactly as on launch day.
  ;({ sql, close } = await makeTestSql({ migrate: false }))
  await sql`
    CREATE TABLE expenses (id text PRIMARY KEY, amount double precision NOT NULL,
      currency text NOT NULL, category text NOT NULL, paid_from text NOT NULL,
      logged_by text NOT NULL, note text NOT NULL DEFAULT '', spent_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL)`
  for (const id of ['e1', 'e2']) {
    await sql`
      INSERT INTO expenses VALUES (${id}, 100, 'THB', 'food', 'asha', 'asha', '',
        now(), now(), now())`
  }
  await expect(runAppMigrations(sql, MIGRATIONS)).rejects.toThrow(/migrate-legacy-trip/)
})

afterEach(() => close())

describe('migrateLegacyTrip', () => {
  it('changes nothing on a dry run', async () => {
    const report = await migrateLegacyTrip(sql, options(false))
    expect(report).toMatchObject({ created: true, expensesMoved: 2 })
    expect(await sql`SELECT id FROM trips`).toEqual([])
    expect((await expenseIds()).every((e) => e.trip_id === null)).toBe(true)
  })

  it('creates the trip, links people and moves the expenses, once', async () => {
    const first = await migrateLegacyTrip(sql, options(true))
    expect(first).toMatchObject({ created: true, expensesMoved: 2 })
    expect((await expenseIds()).map((e) => e.trip_id)).toEqual([first.tripId, first.tripId])

    const again = await migrateLegacyTrip(sql, options(true))
    expect(again).toEqual({ tripId: first.tripId, created: false, expensesMoved: 0 })
    expect(await sql`SELECT id FROM trips`).toHaveLength(1)
  })

  it('lets the owner in on first sign-in when they had no account yet', async () => {
    const { tripId } = await migrateLegacyTrip(sql, options(true))
    const trips = createTripStore(sql)
    expect(await trips.claimInvites('u-an', 'ashar@googlemail.com', true)).toBe(1)
    expect(await trips.getForUser(tripId, 'u-an')).toMatchObject({
      role: 'owner',
      personId: 'asha',
    })
  })

  it('links people who already signed in', async () => {
    await sql`INSERT INTO "user" (id, email, "emailVerified", name)
      VALUES ('u-sup', 'ravi@gmail.com', true, 'Ravi')`
    const { tripId } = await migrateLegacyTrip(sql, options(true))
    expect((await createTripStore(sql).getForUser(tripId, 'u-sup'))?.role).toBe('member')
  })

  it('never moves an expense that already has a trip', async () => {
    await sql`INSERT INTO trips (id, owner_id, config, schema_version)
      VALUES ('other', 'x', '{}'::jsonb, 1)`
    await sql`UPDATE expenses SET trip_id = 'other' WHERE id = 'e2'`
    const report = await migrateLegacyTrip(sql, options(true))
    expect(report.expensesMoved).toBe(1)
    expect((await expenseIds()).find((e) => e.id === 'e2')?.trip_id).toBe('other')
  })

  it('finishes the go-live flow: migrate, move, migrate again', async () => {
    await migrateLegacyTrip(sql, options(true))
    expect(await runAppMigrations(sql, MIGRATIONS)).toEqual(['003_expense_trip_required.sql'])
  })

  it('repairs a trip left without its owner by an interrupted run', async () => {
    await sql`INSERT INTO trips (id, owner_id, config, schema_version)
      VALUES ('orphan', 'x', ${JSON.stringify(thailandTrip)}::jsonb, 1)`
    const report = await migrateLegacyTrip(sql, options(true))
    expect(report.tripId).toBe('orphan')
    expect(await sql`SELECT id FROM trips`).toHaveLength(1)
    expect(await sql`SELECT role FROM trip_members WHERE trip_id = 'orphan'`).toEqual([
      { role: 'owner' },
      { role: 'member' },
    ])
  })

  it('refuses a traveller id the trip does not have', async () => {
    await expect(
      migrateLegacyTrip(sql, {
        ...options(true),
        owner: { email: 'a@gmail.com', personId: 'ghost' },
      }),
    ).rejects.toThrow(/ghost/)
  })
})
