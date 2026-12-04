import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { makeTestSql } from '../../../test/pglite'
import type { ExpenseInput } from '../expense'
import type { SqlTag } from './sql'
import { createSqlExpenseStore, ExpenseNotFoundError, type ExpenseStore } from './store'

const input: ExpenseInput = {
  amount: 175,
  currency: 'THB',
  category: 'transport',
  paidFrom: 'asha',
  loggedBy: 'ravi',
  note: 'Ban Phe → Ekkamai coach',
  spentAt: '2026-11-28T05:00:00.000Z',
}

const ID = '6f1c2b1e-8d4a-4c8e-9a51-1f2e3d4c5b6a'

let sql: SqlTag
let close: () => Promise<void>
let store: ExpenseStore

beforeEach(async () => {
  ;({ sql, close } = await makeTestSql())
  for (const id of ['trip-a', 'trip-b']) {
    await sql`INSERT INTO trips (id, owner_id, config, schema_version)
      VALUES (${id}, 'owner', '{}'::jsonb, 1)`
  }
  store = createSqlExpenseStore(sql)
})

afterEach(() => close())

describe('SQL expense store', () => {
  it('creates, lists, updates and deletes within one trip', async () => {
    const created = await store.create('trip-a', input)
    expect(created.amount).toBe(175)
    expect(await store.list('trip-a')).toEqual([created])

    const updated = await store.update('trip-a', created.id, { ...input, amount: 170 })
    expect(updated.amount).toBe(170)

    await store.remove('trip-a', created.id)
    expect(await store.list('trip-a')).toEqual([])
  })

  it('lists only its own trip, newest first', async () => {
    await store.create('trip-a', { ...input, spentAt: '2026-11-27T05:00:00.000Z' })
    await store.create('trip-a', input)
    await store.create('trip-b', { ...input, note: 'other trip' })
    const listed = await store.list('trip-a')
    expect(listed.map((e) => e.spentAt)).toEqual([
      '2026-11-28T05:00:00.000Z',
      '2026-11-27T05:00:00.000Z',
    ])
  })

  it('cannot touch an expense through another trip', async () => {
    const created = await store.create('trip-a', input)
    await expect(store.update('trip-b', created.id, input)).rejects.toThrow(ExpenseNotFoundError)
    await expect(store.remove('trip-b', created.id)).rejects.toThrow(ExpenseNotFoundError)
    expect(await store.list('trip-a')).toHaveLength(1)
  })

  it('saves a retried create only once', async () => {
    const first = await store.create('trip-a', input, ID)
    const again = await store.create('trip-a', input, ID)
    expect(again).toEqual(first)
    expect(await store.list('trip-a')).toHaveLength(1)
  })

  it("never returns another trip's expense for a colliding id", async () => {
    await store.create('trip-a', { ...input, note: 'private' }, ID)
    await expect(store.create('trip-b', input, ID)).rejects.toThrow(ExpenseNotFoundError)
    expect(await store.list('trip-b')).toEqual([])
  })

  it('stops a capped create at the limit but still returns a saved repeat', async () => {
    const first = await store.createCapped('trip-a', input, ID, 1)
    expect(first).not.toBeNull()
    expect(await store.createCapped('trip-a', input, crypto.randomUUID(), 1)).toBeNull()
    expect(await store.createCapped('trip-a', input, ID, 1)).toEqual(first)
    expect(await store.list('trip-a')).toHaveLength(1)
  })

  it("never returns another trip's expense for a colliding id, capped or not", async () => {
    await store.createCapped('trip-a', { ...input, note: 'private' }, ID, 10)
    await expect(store.createCapped('trip-b', input, ID, 10)).rejects.toThrow(ExpenseNotFoundError)
    expect(await store.list('trip-b')).toEqual([])
  })
})
