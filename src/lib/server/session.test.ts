import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { makeTestSql } from '../../../test/pglite'
import { thailandTrip } from '../../../test/trips'
import { resolveSessionUser } from './session'
import type { SqlTag } from './sql'
import { createTripStore, type TripStore } from './trip-store'

let sql: SqlTag
let close: () => Promise<void>
let trips: TripStore

beforeEach(async () => {
  ;({ sql, close } = await makeTestSql())
  trips = createTripStore(sql)
})
afterEach(() => close())

const ravi = { id: 'u-sup', email: 'ravi@gmail.com', emailVerified: true, name: 'Ravi' }

describe('resolveSessionUser', () => {
  it('lets someone already signed in into a trip they were invited to afterwards', async () => {
    const trip = await trips.create({ userId: 'u-an', email: 'an@gmail.com' }, thailandTrip, null)
    await resolveSessionUser(ravi, trips)
    expect(await trips.getForUser(trip.id, 'u-sup')).toBeNull()

    await trips.addMember(trip.id, 'ravi@gmail.com', 'ravi')
    await resolveSessionUser(ravi, trips)
    expect((await trips.getForUser(trip.id, 'u-sup'))?.personId).toBe('ravi')
  })

  it('never claims invites for the local development user', async () => {
    const trip = await trips.create({ userId: 'u-an', email: 'an@gmail.com' }, thailandTrip, null)
    await trips.addMember(trip.id, 'ravi@gmail.com', 'ravi')
    await resolveSessionUser({ ...ravi, id: 'dev:ravi@gmail.com' }, trips, { dev: true })
    const members = await trips.listMembers(trip.id)
    expect(members.find((m) => m.email === 'ravi@gmail.com')?.userId).toBeNull()
  })
})
