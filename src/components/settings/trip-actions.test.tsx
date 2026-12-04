// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => nav }))

import { TripActions } from './trip-actions'

const calls = () =>
  vi.mocked(fetch).mock.calls.map(([url, init]) => ({
    url: String(url),
    method: (init as RequestInit | undefined)?.method ?? 'GET',
    body: (init as RequestInit | undefined)?.body,
  }))

beforeEach(() => {
  nav.push.mockClear()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 204 })),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('TripActions', () => {
  it('archives your own trip before starting a new one', async () => {
    render(<TripActions tripId="t1" name="Goa" role="owner" status="active" />)
    fireEvent.click(screen.getByRole('button', { name: 'Start a new trip' }))
    fireEvent.click(screen.getByRole('button', { name: 'Archive and start' }))
    await vi.waitFor(() => expect(nav.push).toHaveBeenCalledWith('/new'))
    expect(calls()).toEqual([
      { url: '/api/trips/t1', method: 'PATCH', body: JSON.stringify({ status: 'archived' }) },
    ])
  })

  it("never archives someone else's trip", async () => {
    render(<TripActions tripId="t1" name="Goa" role="member" status="active" />)
    fireEvent.click(screen.getByRole('button', { name: 'Start a new trip' }))
    await vi.waitFor(() => expect(nav.push).toHaveBeenCalledWith('/new'))
    expect(calls()).toEqual([])
    expect(screen.queryByRole('button', { name: 'Delete trip' })).toBeNull()
  })

  it('deletes only after the trip name is typed exactly', async () => {
    render(<TripActions tripId="t1" name="Goa" role="owner" status="active" />)
    fireEvent.click(screen.getByRole('button', { name: 'Delete trip' }))
    const confirm = screen.getByRole('button', { name: 'Delete forever' })
    expect(confirm).toHaveProperty('disabled', true)
    fireEvent.change(screen.getByLabelText('Type the trip name to confirm'), {
      target: { value: 'goa' },
    })
    expect(confirm).toHaveProperty('disabled', true)
    fireEvent.change(screen.getByLabelText('Type the trip name to confirm'), {
      target: { value: 'Goa' },
    })
    fireEvent.click(confirm)
    await vi.waitFor(() => expect(nav.push).toHaveBeenCalledWith('/trips'))
    expect(calls()).toEqual([{ url: '/api/trips/t1', method: 'DELETE', body: undefined }])
  })

  it('lets the owner unarchive', async () => {
    render(<TripActions tripId="t1" name="Goa" role="owner" status="archived" />)
    fireEvent.click(screen.getByRole('button', { name: 'Unarchive' }))
    await vi.waitFor(() => expect(nav.refresh).toHaveBeenCalled())
    expect(calls()[0]).toMatchObject({
      method: 'PATCH',
      body: JSON.stringify({ status: 'active' }),
    })
  })
})
