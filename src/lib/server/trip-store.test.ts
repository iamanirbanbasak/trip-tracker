import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { thailandTrip, threeZoneTrip } from '../../../test/trips'
import { makeTestSql } from '../../../test/pglite'
import type { SqlTag } from './sql'
import { createSqlExpenseStore } from './store'
import {
  ArchivedTripError,
  createTripStore,
  LastOwnerError,
  StaleTripError,
  type TripStore,
} from './trip-store'

const alice = { userId: 'u-alice', email: 'Alice@Example.org' }

let sql: SqlTag
let close: () => Promise<void>
let trips: TripStore

beforeEach(async () => {
  ;({ sql, close } = await makeTestSql())
  trips = createTripStore(sql)
})

afterEach(() => close())

describe('trip store', () => {
  it('creates a trip owned by its creator and hides it from everyone else', async () => {
    const created = await trips.create(alice, thailandTrip, 'asha')
    expect(created).toMatchObject({ status: 'active', role: 'owner', personId: 'asha' })
    expect(created.id).toMatch(/^[A-Za-z0-9_-]{21}$/)
    expect(created.trip.name).toBe('Thailand trip')

    expect((await trips.getForUser(created.id, 'u-alice'))?.role).toBe('owner')
    expect(await trips.getForUser(created.id, 'u-bob')).toBeNull()
    expect(await trips.listForUser('u-bob')).toEqual([])
  })

  it('lists a user’s trips, most recently opened first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'))
    const first = await trips.create(alice, thailandTrip, null)
    vi.setSystemTime(new Date('2026-12-01T10:01:00Z'))
    const second = await trips.create(alice, threeZoneTrip, null)
    vi.setSystemTime(new Date('2026-12-01T10:02:00Z'))
    await trips.markOpened(first.id, 'u-alice')
    vi.useRealTimers()
    const listed = await trips.listForUser('u-alice')
    expect(listed.map((t) => t.id)).toEqual([first.id, second.id])
    expect(listed[0]).toMatchObject({
      name: 'Thailand trip',
      status: 'active',
      role: 'owner',
      firstDay: '2026-11-22',
      lastDay: '2026-12-02',
    })
  })

  it('refuses a stale save and saves on an archived trip', async () => {
    const created = await trips.create(alice, thailandTrip, null)
    const updatedAt = await trips.updateConfig(created.id, threeZoneTrip, created.updatedAt)
    expect((await trips.getForUser(created.id, 'u-alice'))?.trip.name).toBe('Spring city hop')
    await expect(trips.updateConfig(created.id, thailandTrip, created.updatedAt)).rejects.toThrow(
      StaleTripError,
    )

    await trips.setStatus(created.id, 'archived')
    await expect(trips.updateConfig(created.id, thailandTrip, updatedAt)).rejects.toThrow(
      ArchivedTripError,
    )
    expect((await trips.getForUser(created.id, 'u-alice'))?.status).toBe('archived')
  })

  it('lets an invited Gmail account in only once Google has verified it', async () => {
    const created = await trips.create(alice, thailandTrip, 'asha')
    await trips.addMember(created.id, 'J.Doe+x@gmail.com', 'ravi')
    expect(await trips.claimInvites('u-bob', 'jdoe@googlemail.com', false)).toBe(0)
    expect(await trips.getForUser(created.id, 'u-bob')).toBeNull()

    expect(await trips.claimInvites('u-bob', 'jdoe@googlemail.com', true)).toBe(1)
    expect(await trips.getForUser(created.id, 'u-bob')).toMatchObject({
      role: 'member',
      personId: 'ravi',
    })
    const members = await trips.listMembers(created.id)
    expect(members).toContainEqual({
      email: 'jdoe@gmail.com',
      userId: 'u-bob',
      role: 'member',
      personId: 'ravi',
    })
  })

  it('never removes the owner', async () => {
    const created = await trips.create(alice, thailandTrip, null)
    await expect(trips.removeMember(created.id, 'alice@example.org')).rejects.toThrow(
      LastOwnerError,
    )
  })

  it('deletes a trip with its members and expenses', async () => {
    const created = await trips.create(alice, thailandTrip, null)
    const expenses = createSqlExpenseStore(sql)
    await expenses.create(created.id, {
      amount: 100,
      currency: 'THB',
      category: 'food',
      paidFrom: 'asha',
      loggedBy: 'asha',
      note: '',
      spentAt: '2026-11-24T05:00:00.000Z',
    })
    await trips.remove(created.id)
    expect(await trips.getForUser(created.id, 'u-alice')).toBeNull()
    expect(await sql`SELECT id FROM expenses`).toEqual([])
    expect(await sql`SELECT email FROM trip_members`).toEqual([])
  })
})

describe('trip store, review fixes', () => {
  it('saves when the database keeps microseconds the browser never saw', async () => {
    const created = await trips.create(alice, thailandTrip, null)
    await sql`UPDATE trips SET updated_at = '2026-12-01T10:00:00.123456Z' WHERE id = ${created.id}`
    const loaded = await trips.getForUser(created.id, 'u-alice')
    expect(loaded?.updatedAt).toBe('2026-12-01T10:00:00.123Z')
    await expect(
      trips.updateConfig(created.id, thailandTrip, loaded?.updatedAt ?? ''),
    ).resolves.toBeTruthy()
  })

  it('lists the trip you opened last first, not the one someone edited last', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'))
    const mine = await trips.create(alice, thailandTrip, null)
    vi.setSystemTime(new Date('2026-12-01T10:01:00Z'))
    const theirs = await trips.create({ userId: 'u-eve', email: 'eve@x.org' }, threeZoneTrip, null)
    await trips.addMember(theirs.id, 'alice@example.org', null)
    await trips.claimInvites('u-alice', 'alice@example.org', true)
    vi.setSystemTime(new Date('2026-12-01T10:02:00Z'))
    await trips.markOpened(mine.id, 'u-alice')
    vi.setSystemTime(new Date('2026-12-01T10:03:00Z'))
    await trips.updateConfig(theirs.id, threeZoneTrip, theirs.updatedAt)
    vi.useRealTimers()
    expect((await trips.listForUser('u-alice')).map((t) => t.id)).toEqual([mine.id, theirs.id])
  })
})
