import type { Member, TripStatus } from './server/trip-store'
import type { Trip } from './trip/schema'

/** What every call returns: success with data, or a sentence to show the person. */
export type ApiResult<T = object> = ({ ok: true } & T) | { ok: false; message: string }

const OFFLINE = 'No connection. Try again when you have signal.'

interface Answer {
  status: number
  body: { error?: string; code?: string } & Record<string, unknown>
}

/** One request; never throws, so screens only ever deal with a result. */
const call = async (url: string, init: RequestInit = {}): Promise<Answer | null> => {
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      ...init,
      headers: init.body ? { 'Content-Type': 'application/json', ...init.headers } : init.headers,
    })
    const body = res.status === 204 ? {} : ((await res.json().catch(() => ({}))) as Answer['body'])
    return { status: res.status, body }
  } catch (error: unknown) {
    console.warn(`No connection for ${init.method ?? 'GET'} ${url}`, error)
    return null
  }
}

const failure = (answer: Answer | null): { ok: false; message: string } => ({
  ok: false,
  message: answer ? (answer.body.error ?? `Something went wrong (${answer.status}).`) : OFFLINE,
})

/** A 2xx answer, or null for a refusal or no connection (`failure` explains which). */
const success = (answer: Answer | null): Answer | null =>
  answer !== null && answer.status >= 200 && answer.status < 300 ? answer : null

const tripUrl = (tripId: string) => `/api/trips/${encodeURIComponent(tripId)}`

export const createTrip = async (
  trip: Trip,
  personId: string | null,
): Promise<ApiResult<{ id: string }>> => {
  const answer = await call('/api/trips', {
    method: 'POST',
    body: JSON.stringify({ trip, personId }),
  })
  const done = success(answer)
  if (!done) return failure(answer)
  return { ok: true, id: (done.body.trip as { id: string }).id }
}

export const saveTrip = async (
  tripId: string,
  trip: Trip,
  updatedAt: string,
): Promise<{ ok: true; updatedAt: string } | { ok: false; message: string; stale: boolean }> => {
  const answer = await call(tripUrl(tripId), {
    method: 'PUT',
    body: JSON.stringify({ trip, updatedAt }),
  })
  const done = success(answer)
  if (!done) return { ...failure(answer), stale: answer?.body.code === 'stale' }
  return { ok: true, updatedAt: String(done.body.updatedAt) }
}

export const setTripStatus = async (tripId: string, status: TripStatus): Promise<ApiResult> => {
  const answer = await call(tripUrl(tripId), { method: 'PATCH', body: JSON.stringify({ status }) })
  return success(answer) ? { ok: true } : failure(answer)
}

export const deleteTrip = async (tripId: string): Promise<ApiResult> => {
  const answer = await call(tripUrl(tripId), { method: 'DELETE' })
  return success(answer) ? { ok: true } : failure(answer)
}

export const listMembers = async (tripId: string): Promise<ApiResult<{ members: Member[] }>> => {
  const answer = await call(`${tripUrl(tripId)}/members`)
  const done = success(answer)
  if (!done) return failure(answer)
  return { ok: true, members: done.body.members as Member[] }
}

export const inviteMember = async (
  tripId: string,
  email: string,
  personId: string | null,
): Promise<ApiResult<{ members: Member[] }>> => {
  const answer = await call(`${tripUrl(tripId)}/members`, {
    method: 'POST',
    body: JSON.stringify({ email, personId }),
  })
  const done = success(answer)
  if (!done) return failure(answer)
  return { ok: true, members: done.body.members as Member[] }
}

export const removeMember = async (tripId: string, email: string): Promise<ApiResult> => {
  const answer = await call(`${tripUrl(tripId)}/members?email=${encodeURIComponent(email)}`, {
    method: 'DELETE',
  })
  return success(answer) ? { ok: true } : failure(answer)
}
