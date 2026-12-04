import { NextResponse } from 'next/server'

import type { SessionUser } from './session'
import type { ExpenseStore } from './store'
import type { Role, TripRecord, TripStore } from './trip-store'

export interface RouteDeps {
  getUser: () => Promise<SessionUser | null>
  trips: TripStore
  expenses: ExpenseStore
}

export type Access =
  | { ok: true; value: { user: SessionUser; record: TripRecord } }
  | { ok: false; response: NextResponse }

const NOT_FOUND = () => NextResponse.json({ error: 'Trip not found.' }, { status: 404 })

/**
 * The only door to a trip. Signed out: 401. Not a member, or a member asking for
 * an owner-only action: 404, so a trip id never reveals that the trip exists.
 */
export const requireTripAccess = async (
  deps: RouteDeps,
  tripId: string,
  need: Role,
): Promise<Access> => {
  const user = await deps.getUser()
  if (!user) {
    return { ok: false, response: NextResponse.json({ error: 'Sign in first.' }, { status: 401 }) }
  }
  const record = await deps.trips.getForUser(tripId, user.id)
  if (!record || (need === 'owner' && record.role !== 'owner')) {
    return { ok: false, response: NOT_FOUND() }
  }
  return { ok: true, value: { user, record } }
}
