// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SWRConfig } from 'swr'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { makeExpense } from '../../../test/factories'
import { thailandTrip, threeZoneTrip } from '../../../test/trips'
import type { Trip } from '@/lib/trip/schema'

import type { TripMeta } from './trip-context'

const META: TripMeta = { tripId: 't1', role: 'owner', personId: null, status: 'active' }

const nav = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }))
const auth = vi.hoisted(() => ({ signOut: vi.fn() }))
const leave = vi.hoisted(() => ({ hardNavigate: vi.fn() }))

// The App Router isn't mounted in a component test; navigation is Next.js's job.
vi.mock('next/navigation', () => ({ useRouter: () => nav }))
// Better Auth's client talks to the server; here it answers as told.
vi.mock('better-auth/react', () => ({ createAuthClient: () => auth }))
// A full page load: nothing of the last person stays in memory or behind Back.
vi.mock('@/lib/navigate', () => leave)

/** Fresh modules per render, so the minute clock in `useNow` starts at the faked time. */
const renderTrip = async (trip: Trip, meta: TripMeta = META) => {
  vi.resetModules()
  const { TripProvider } = await import('./trip-context')
  const { TripApp } = await import('./trip-app')
  // A fresh SWR cache per render: node_modules aren't reset by resetModules.
  return render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <TripProvider trip={trip} meta={meta}>
        <TripApp userId="u1" />
      </TripProvider>
    </SWRConfig>,
  )
}

beforeEach(() => {
  // jsdom has no layout, so it has no scrolling either.
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ expenses: [] })),
  )
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('TripApp', () => {
  it('renders the Thailand trip as today', async () => {
    vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
    await renderTrip(thailandTrip)

    expect(await screen.findByRole('heading', { name: 'Thailand trip' })).toBeTruthy()
    expect(screen.getAllByText(/India/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Bali Hai/).length).toBeGreaterThan(0)
  })

  it('renders a different trip with none of the Thailand wording', async () => {
    vi.setSystemTime(new Date('2026-03-29T10:00:00+01:00'))
    await renderTrip(threeZoneTrip)

    expect(await screen.findByRole('heading', { name: 'Spring city hop' })).toBeTruthy()
    expect(screen.getAllByText(/Eurostar/).length).toBeGreaterThan(0)

    fireEvent.click(screen.getByRole('button', { name: 'Summary' }))
    expect(await screen.findByText(/Spent so far/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Nearby' }))
    const text = document.body.textContent ?? ''
    for (const word of ['India', 'baht', 'Thai', 'Travel card', 'Pattaya', '7-Eleven']) {
      expect(text).not.toContain(word)
    }
  })

  it('still opens when stored expenses use a currency, category or wallet the trip dropped', async () => {
    vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
    const orphan = makeExpense({
      amount: 10,
      currency: 'EUR',
      category: 'gone',
      paidFrom: 'old-wallet',
      note: 'Orphan spend',
    })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ expenses: [orphan] })),
    )
    await renderTrip(thailandTrip)

    expect(await screen.findByRole('heading', { name: 'Thailand trip' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Expenses' }))
    expect((await screen.findAllByText(/Orphan spend/)).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/no rate/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Summary' }))
    expect(await screen.findByText(/Spent so far/)).toBeTruthy()
    expect(screen.getAllByText(/old-wallet/).length).toBeGreaterThan(0)
  })

  it("loads this trip's expenses and skips the picker for a linked traveller", async () => {
    vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
    await renderTrip(thailandTrip, { ...META, personId: 'ravi' })

    expect(await screen.findByRole('heading', { name: 'Thailand trip' })).toBeTruthy()
    const urls = vi.mocked(fetch).mock.calls.map(([url]) => String(url))
    expect(urls).toContain('/api/trips/t1/expenses')
    expect(screen.queryByText('Whose phone is this?')).toBeNull()
    expect(screen.getByText(/Ravi/)).toBeTruthy()
  })

  it('stays signed in and keeps data when sign-out cannot reach the server', async () => {
    vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
    leave.hardNavigate.mockClear()
    auth.signOut.mockResolvedValue({ data: null, error: { status: 0, message: 'offline' } })
    window.localStorage.setItem('outbox:u1:t1', '[]')
    await renderTrip(thailandTrip, { ...META, personId: 'asha' })

    window.localStorage.setItem('expenses:u1:t1', '[]')
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    await vi.waitFor(() => expect(window.localStorage.getItem('expenses:u1:t1')).toBeNull())
    expect(leave.hardNavigate).not.toHaveBeenCalled()
    // Unsynced expenses stay until they can be sent; the cached trip data goes.
    expect(window.localStorage.getItem('outbox:u1:t1')).toBe('[]')
  })

  it('treats an already-ended session as signed out', async () => {
    vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
    leave.hardNavigate.mockClear()
    auth.signOut.mockResolvedValue({ data: null, error: { status: 401, message: 'no session' } })
    window.localStorage.setItem('outbox:u1:t1', '[]')
    await renderTrip(thailandTrip, { ...META, personId: 'asha' })

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    await vi.waitFor(() => expect(leave.hardNavigate).toHaveBeenCalledWith('/login'))
    expect(window.localStorage.getItem('outbox:u1:t1')).toBeNull()
  })

  it('clears this phone and goes to sign-in once the server confirms', async () => {
    vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
    leave.hardNavigate.mockClear()
    auth.signOut.mockResolvedValue({ data: { success: true }, error: null })
    window.localStorage.setItem('outbox:u1:t1', '[]')
    window.localStorage.setItem('outbox:u2:t1', '[]')
    await renderTrip(thailandTrip, { ...META, personId: 'asha' })

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
    await vi.waitFor(() => expect(leave.hardNavigate).toHaveBeenCalledWith('/login'))
    expect(window.localStorage.getItem('outbox:u1:t1')).toBeNull()
    expect(window.localStorage.getItem('outbox:u2:t1')).toBe('[]')
  })

  it('does not treat a refused or rate-limited sign-out as signed out', async () => {
    for (const status of [403, 429]) {
      cleanup()
      vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
      leave.hardNavigate.mockClear()
      auth.signOut.mockResolvedValue({ data: null, error: { status, message: 'refused' } })
      await renderTrip(thailandTrip, { ...META, personId: 'asha' })
      fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))
      await vi.waitFor(() => expect(auth.signOut).toHaveBeenCalled())
      await new Promise((resolve) => setTimeout(resolve, 20))
      expect(leave.hardNavigate).not.toHaveBeenCalled()
    }
  })

  it('asks before signing out with expenses not yet synced', async () => {
    vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
    leave.hardNavigate.mockClear()
    auth.signOut.mockClear()
    auth.signOut.mockResolvedValue({ data: { success: true }, error: null })
    const op = {
      kind: 'create',
      id: 'p1',
      seq: 1,
      queuedAt: '2026-11-24T01:00:00.000Z',
      input: {
        amount: 50,
        currency: 'THB',
        category: 'food',
        paidFrom: 'asha',
        loggedBy: 'asha',
        note: '',
        spentAt: '2026-11-24T01:00:00.000Z',
      },
    }
    window.localStorage.setItem('outbox:u1:t1', JSON.stringify([op]))
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? new Response(null, { status: 503 })
          : Response.json({ expenses: [] }),
      ),
    )
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await renderTrip(thailandTrip, { ...META, personId: 'asha' })

    expect(await screen.findByText(/1 to sync/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/1 expense/))
    expect(auth.signOut).not.toHaveBeenCalled()
    confirm.mockRestore()
  })

  it("takes over the old app's unsynced changes on first open", async () => {
    vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
    window.localStorage.setItem('trip-outbox-v1', '[]')
    window.localStorage.setItem('trip-expenses-cache-v1', '[]')
    await renderTrip(thailandTrip, { ...META, tripId: 't-legacy', personId: 'asha' })
    await screen.findByRole('heading', { name: 'Thailand trip' })
    expect(window.localStorage.getItem('trip-expenses-cache-v1')).toBeNull()
  })

  it('shows an archived trip read-only', async () => {
    vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
    await renderTrip(thailandTrip, { ...META, personId: 'asha', status: 'archived' })
    expect(await screen.findByText(/This trip is archived/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Add expense' })).toBeNull()
    expect(screen.getByRole('link', { name: 'All trips' })).toBeTruthy()
  })

  it('offers no edit or delete on an archived trip', async () => {
    vi.setSystemTime(new Date('2026-11-24T09:00:00+07:00'))
    const spend = makeExpense({ note: 'Old coffee' })
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ expenses: [spend] })),
    )
    await renderTrip(thailandTrip, { ...META, personId: 'asha', status: 'archived' })
    fireEvent.click(await screen.findByRole('button', { name: 'Expenses' }))
    fireEvent.click((await screen.findAllByText(/Old coffee/))[0])
    expect(screen.queryByRole('button', { name: /Edit/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Delete/ })).toBeNull()
  })
})
