import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { makeTestSql } from '../../../test/pglite'
import { thailandTrip } from '../../../test/trips'
import type { Expense } from '../expense'
import type { SessionUser } from './session'
import { createSqlExpenseStore, type ExpenseStore } from './store'
import { MAX_BODY_BYTES } from './http'
import { makeTripRoutes, type TripRoutes } from './trip-routes'
import { createTripStore, type TripRecord, type TripStore } from './trip-store'

const ALICE: SessionUser = {
  id: 'u-alice',
  email: 'alice@example.org',
  emailVerified: true,
  name: 'Alice',
}
const BOB: SessionUser = { id: 'u-bob', email: 'bob@gmail.com', emailVerified: true, name: 'Bob' }

const spend = {
  amount: 150,
  currency: 'THB',
  category: 'transport',
  paidFrom: 'ravi',
  loggedBy: 'ravi',
  note: 'Coach',
  spentAt: '2026-11-23T06:30:00+07:00',
}

let close: () => Promise<void>
let trips: TripStore
let expenses: ExpenseStore
let routes: TripRoutes
let user: SessionUser | null

const req = (method: string, body?: unknown, url = 'http://localhost/api') =>
  new Request(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
const trip = (tripId: string) => ({ params: Promise.resolve({ tripId }) })
const archive = { status: 'archived' }
const statusOf = async (pending: Promise<Response>): Promise<number> => (await pending).status
const expense = (tripId: string, id: string) => ({ params: Promise.resolve({ tripId, id }) })

const createTrip = async (): Promise<TripRecord> => {
  user = ALICE
  const res = await routes.trips.POST(req('POST', { trip: thailandTrip, personId: 'asha' }))
  expect(res.status).toBe(201)
  return ((await res.json()) as { trip: TripRecord }).trip
}

beforeEach(async () => {
  const db = await makeTestSql()
  close = db.close
  trips = createTripStore(db.sql)
  expenses = createSqlExpenseStore(db.sql)
  routes = makeTripRoutes(() => ({ getUser: async () => user, trips, expenses }))
  user = null
})

afterEach(() => close())

describe('trips API isolation', () => {
  it('shows a trip only to its members, as 404 to everyone else', async () => {
    const created = await createTrip()
    const added = await routes.expenses.POST(req('POST', spend), trip(created.id))
    const { expense: saved } = (await added.json()) as { expense: Expense }

    user = BOB
    const attempts = [
      routes.trip.GET(req('GET'), trip(created.id)),
      routes.trip.PUT(
        req('PUT', { trip: thailandTrip, updatedAt: created.updatedAt }),
        trip(created.id),
      ),
      routes.trip.PATCH(req('PATCH', archive), trip(created.id)),
      routes.trip.DELETE(req('DELETE'), trip(created.id)),
      routes.members.GET(req('GET'), trip(created.id)),
      routes.members.POST(req('POST', { email: BOB.email, personId: null }), trip(created.id)),
      routes.expenses.GET(req('GET'), trip(created.id)),
      routes.expenses.POST(req('POST', spend), trip(created.id)),
      routes.expense.PUT(req('PUT', spend), expense(created.id, saved.id)),
      routes.expense.DELETE(req('DELETE'), expense(created.id, saved.id)),
    ]
    for (const res of await Promise.all(attempts)) expect(res.status).toBe(404)

    const listed = (await (await routes.trips.GET()).json()) as { trips: unknown[] }
    expect(listed.trips).toEqual([])

    user = ALICE
    const still = (await (await routes.expenses.GET(req('GET'), trip(created.id))).json()) as {
      expenses: Expense[]
    }
    expect(still.expenses).toHaveLength(1)
  })

  it('answers 401 when nobody is signed in', async () => {
    const created = await createTrip()
    user = null
    expect(await statusOf(routes.trips.GET())).toBe(401)
    expect(await statusOf(routes.trip.GET(req('GET'), trip(created.id)))).toBe(401)
    expect(await statusOf(routes.expenses.POST(req('POST', spend), trip(created.id)))).toBe(401)
  })

  it('lets an invited member log expenses but not manage the trip', async () => {
    const created = await createTrip()
    const invited = await routes.members.POST(
      req('POST', { email: 'Bob@GoogleMail.com', personId: 'ravi' }),
      trip(created.id),
    )
    expect(invited.status).toBe(201)
    await trips.claimInvites(BOB.id, BOB.email, true)

    user = BOB
    expect(await statusOf(routes.trip.GET(req('GET'), trip(created.id)))).toBe(200)
    expect(await statusOf(routes.expenses.POST(req('POST', spend), trip(created.id)))).toBe(201)
    expect(await statusOf(routes.trip.PATCH(req('PATCH', archive), trip(created.id)))).toBe(404)
    expect(await statusOf(routes.trip.DELETE(req('DELETE'), trip(created.id)))).toBe(404)
    const eve = req('POST', { email: 'eve@x.org', personId: null })
    expect(await statusOf(routes.members.POST(eve, trip(created.id)))).toBe(404)
  })
})

describe('trips API rules', () => {
  it('keeps an archived trip readable but refuses changes', async () => {
    const created = await createTrip()
    const added = await routes.expenses.POST(req('POST', spend), trip(created.id))
    const { expense: saved } = (await added.json()) as { expense: Expense }
    expect(await statusOf(routes.trip.PATCH(req('PATCH', archive), trip(created.id)))).toBe(204)

    expect(await statusOf(routes.trip.GET(req('GET'), trip(created.id)))).toBe(200)
    expect(await statusOf(routes.expenses.GET(req('GET'), trip(created.id)))).toBe(200)
    expect(await statusOf(routes.expenses.POST(req('POST', spend), trip(created.id)))).toBe(409)
    const savedCtx = expense(created.id, saved.id)
    expect(await statusOf(routes.expense.PUT(req('PUT', spend), savedCtx))).toBe(409)
    expect(await statusOf(routes.expense.DELETE(req('DELETE'), savedCtx))).toBe(409)
    const current = (await (await routes.trip.GET(req('GET'), trip(created.id))).json()) as {
      trip: TripRecord
    }
    const put = await routes.trip.PUT(
      req('PUT', { trip: thailandTrip, updatedAt: current.trip.updatedAt }),
      trip(created.id),
    )
    expect(put.status).toBe(409)
  })

  it('refuses a stale trip save', async () => {
    const created = await createTrip()
    const body = { trip: thailandTrip, updatedAt: created.updatedAt }
    expect(await statusOf(routes.trip.PUT(req('PUT', body), trip(created.id)))).toBe(200)
    const again = await routes.trip.PUT(req('PUT', body), trip(created.id))
    expect(again.status).toBe(409)
    expect(((await again.json()) as { code?: string }).code).toBe('stale')
  })

  it("rejects a wallet the trip doesn't have", async () => {
    const created = await createTrip()
    const body = { ...spend, paidFrom: 'nobody' }
    const res = await routes.expenses.POST(req('POST', body), trip(created.id))
    expect(res.status).toBe(422)
    const json = (await res.json()) as { issues: Record<string, string[]> }
    expect(Object.keys(json.issues)).toEqual(['paidFrom'])
  })

  it('refuses to drop a wallet that expenses still use', async () => {
    const created = await createTrip()
    await routes.expenses.POST(req('POST', spend), trip(created.id))
    const edited = {
      ...thailandTrip,
      wallets: thailandTrip.wallets.filter((w) => w.id !== 'ravi'),
    }
    const res = await routes.trip.PUT(
      req('PUT', { trip: edited, updatedAt: created.updatedAt }),
      trip(created.id),
    )
    expect(res.status).toBe(409)
    expect(((await res.json()) as { error: string }).error).toMatch(/ravi/)
  })

  it('rejects a new trip whose traveller link is not one of its people', async () => {
    user = ALICE
    const res = await routes.trips.POST(req('POST', { trip: thailandTrip, personId: 'ghost' }))
    expect(res.status).toBe(422)
  })

  it('refuses member changes on an archived trip, saying it is archived', async () => {
    const created = await createTrip()
    await routes.expenses.POST(req('POST', spend), trip(created.id))
    await routes.trip.PATCH(req('PATCH', archive), trip(created.id))
    const invite = req('POST', { email: 'eve@x.org', personId: null })
    expect(await statusOf(routes.members.POST(invite, trip(created.id)))).toBe(409)
    const edited = { ...thailandTrip, wallets: thailandTrip.wallets.slice(0, 1) }
    const current = (await (await routes.trip.GET(req('GET'), trip(created.id))).json()) as {
      trip: TripRecord
    }
    const res = await routes.trip.PUT(
      req('PUT', { trip: edited, updatedAt: current.trip.updatedAt }),
      trip(created.id),
    )
    expect(res.status).toBe(409)
    expect(((await res.json()) as { error: string }).error).toMatch(/archived/)
  })

  it('rejects a malformed version stamp instead of failing', async () => {
    const created = await createTrip()
    const res = await routes.trip.PUT(
      req('PUT', { trip: thailandTrip, updatedAt: 'yesterday' }),
      trip(created.id),
    )
    expect(res.status).toBe(422)
  })
})

describe('trips API limits', () => {
  const small = { tripsPerUser: 2, expensesPerTrip: 2, membersPerTrip: 2 }
  const limited = () =>
    makeTripRoutes(() => ({ getUser: async () => user, trips, expenses }), small)
  const newTrip = (r: TripRoutes) =>
    r.trips.POST(req('POST', { trip: thailandTrip, personId: 'asha' }))

  it('refuses a request body over the size limit', async () => {
    const created = await createTrip()
    const huge = { ...spend, padding: 'x'.repeat(MAX_BODY_BYTES) }
    const res = await routes.expenses.POST(req('POST', huge), trip(created.id))
    expect(res.status).toBe(413)
    expect(((await res.json()) as { error: string }).error).toMatch(/too large/i)
  })

  it('caps the trips one person owns, archived ones included', async () => {
    const r = limited()
    user = ALICE
    const first = (await (await newTrip(r)).json()) as { trip: TripRecord }
    await r.trip.PATCH(req('PATCH', archive), trip(first.trip.id))
    expect((await newTrip(r)).status).toBe(201)
    const refused = await newTrip(r)
    expect(refused.status).toBe(409)
    expect(((await refused.json()) as { error: string }).error).toMatch(/2 trips/)
  })

  it('does not count trips someone was only invited to', async () => {
    const r = limited()
    user = ALICE
    const made = await Promise.all([newTrip(r), newTrip(r)])
    for (const res of made) {
      const { trip: owned } = (await res.json()) as { trip: TripRecord }
      await trips.addMember(owned.id, BOB.email, null)
    }
    user = BOB
    expect((await newTrip(r)).status).toBe(201)
  })

  it('caps expenses per trip but still accepts a repeat of a saved one', async () => {
    const r = limited()
    user = ALICE
    const made = (await (await newTrip(r)).json()) as { trip: TripRecord }
    const id = crypto.randomUUID()
    expect((await r.expenses.POST(req('POST', { ...spend, id }), trip(made.trip.id))).status).toBe(
      201,
    )
    expect((await r.expenses.POST(req('POST', spend), trip(made.trip.id))).status).toBe(201)
    const refused = await r.expenses.POST(req('POST', spend), trip(made.trip.id))
    expect(refused.status).toBe(409)
    expect(((await refused.json()) as { error: string }).error).toMatch(/2 expenses/)
    // An offline phone re-sending one the server already has must not be told it failed.
    expect((await r.expenses.POST(req('POST', { ...spend, id }), trip(made.trip.id))).status).toBe(
      201,
    )
  })

  it('caps members per trip but lets the owner re-add someone already on it', async () => {
    const r = limited()
    user = ALICE
    const made = (await (await newTrip(r)).json()) as { trip: TripRecord }
    const invite = (email: string) =>
      r.members.POST(req('POST', { email, personId: null }), trip(made.trip.id))
    expect((await invite(BOB.email)).status).toBe(201)
    const refused = await invite('carol@example.org')
    expect(refused.status).toBe(409)
    expect(((await refused.json()) as { error: string }).error).toMatch(/2 people/)
    expect((await invite('B.O.B+trip@gmail.com')).status).toBe(201)
  })
})
