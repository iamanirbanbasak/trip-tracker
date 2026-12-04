import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { makeTestSql } from '../../../test/pglite'
import { runAppMigrations } from './migrate'

const MIGRATIONS = path.resolve(import.meta.dirname, '../../../migrations')

let close: (() => Promise<void>) | null = null
afterEach(async () => {
  await close?.()
  close = null
})

describe('runAppMigrations', () => {
  it('applies migrations once and records them', async () => {
    const db = await makeTestSql({ migrate: false })
    close = db.close
    expect(await runAppMigrations(db.sql, MIGRATIONS)).toEqual([
      '001_trips.sql',
      '002_member_opened.sql',
      '003_expense_trip_required.sql',
    ])
    expect(await runAppMigrations(db.sql, MIGRATIONS)).toEqual([])
  })

  it('refuses to require trip_id while expenses have no trip', async () => {
    const db = await makeTestSql({ migrate: false })
    close = db.close
    const onlyFirst = await mkdtemp(path.join(tmpdir(), 'migrations-'))
    await copyFile(path.join(MIGRATIONS, '001_trips.sql'), path.join(onlyFirst, '001_trips.sql'))
    await runAppMigrations(db.sql, onlyFirst)
    await rm(onlyFirst, { recursive: true })
    await db.sql`
      INSERT INTO expenses (id, amount, currency, category, paid_from, logged_by, note,
        spent_at, created_at, updated_at)
      VALUES ('e1', 100, 'THB', 'food', 'asha', 'asha', '', now(), now(), now())`
    await expect(runAppMigrations(db.sql, MIGRATIONS)).rejects.toThrow(/migrate-legacy-trip/)
  })

  it('keeps existing expense columns', async () => {
    const db = await makeTestSql({ migrate: false })
    close = db.close
    await db.sql`
      CREATE TABLE expenses (id text PRIMARY KEY, amount double precision NOT NULL,
        currency text NOT NULL, category text NOT NULL, paid_from text NOT NULL,
        logged_by text NOT NULL, note text NOT NULL DEFAULT '', spent_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL)`
    await db.sql`
      INSERT INTO expenses VALUES ('e1', 130, 'THB', 'food', 'ravi', 'ravi', 'Snacks',
        '2026-11-23T09:40:00Z', '2026-11-23T09:41:00Z', '2026-11-23T09:41:00Z')`
    const onlyFirst = await mkdtemp(path.join(tmpdir(), 'migrations-'))
    await copyFile(path.join(MIGRATIONS, '001_trips.sql'), path.join(onlyFirst, '001_trips.sql'))
    await runAppMigrations(db.sql, onlyFirst)
    await rm(onlyFirst, { recursive: true })
    const [row] = await db.sql<{ note: string; amount: number; trip_id: string | null }>`
      SELECT note, amount, trip_id FROM expenses WHERE id = 'e1'`
    expect(row).toEqual({ note: 'Snacks', amount: 130, trip_id: null })
  })
})
