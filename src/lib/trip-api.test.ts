import { afterEach, describe, expect, it, vi } from 'vitest'

import { thailandTrip } from '../../test/trips'
import { createTrip, inviteMember, saveTrip, setTripStatus } from './trip-api'

const answer = (status: number, body?: unknown) =>
  vi.fn(async () =>
    body === undefined ? new Response(null, { status }) : Response.json(body, { status }),
  )

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('trip API client', () => {
  it('creates a trip and returns its id', async () => {
    const fetchMock = answer(201, { trip: { id: 'abc' } })
    vi.stubGlobal('fetch', fetchMock)
    expect(await createTrip(thailandTrip, 'asha')).toEqual({ ok: true, id: 'abc' })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/trips')
    expect(JSON.parse(String(init.body))).toMatchObject({ personId: 'asha' })
  })

  it('marks a 409 on save as stale only when the trip changed underneath', async () => {
    vi.stubGlobal(
      'fetch',
      answer(409, { error: 'This trip was changed by someone else.', code: 'stale' }),
    )
    expect(await saveTrip('t1', thailandTrip, 'x')).toEqual({
      ok: false,
      message: 'This trip was changed by someone else.',
      stale: true,
    })
    vi.stubGlobal('fetch', answer(409, { error: 'Expenses still use wallet "card".' }))
    expect(await saveTrip('t1', thailandTrip, 'x')).toEqual({
      ok: false,
      message: 'Expenses still use wallet "card".',
      stale: false,
    })
  })

  it("passes the server's message through and survives no signal", async () => {
    vi.stubGlobal('fetch', answer(422, { error: 'Check the email address.' }))
    expect(await inviteMember('t1', 'nope', null)).toEqual({
      ok: false,
      message: 'Check the email address.',
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('offline'))),
    )
    expect(await setTripStatus('t1', 'archived')).toEqual({
      ok: false,
      message: 'No connection. Try again when you have signal.',
    })
  })
})
