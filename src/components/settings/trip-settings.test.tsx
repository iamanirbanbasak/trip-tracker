// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => nav }))

import { thailandTrip } from '../../../test/trips'
import type { Member } from '@/lib/server/trip-store'

import { TripSettings } from './trip-settings'

/** The members panel only: querying the whole page (a full trip editor) is slow. */
const people = () =>
  within(document.querySelector<HTMLElement>('[aria-label="People on this trip"]') ?? document.body)

const OWNER: Member = { email: 'me@gmail.com', userId: 'u1', role: 'owner', personId: 'asha' }

const renderSettings = (role: 'owner' | 'member', status: 'active' | 'archived' = 'active') =>
  render(
    <TripSettings
      tripId="t1"
      trip={thailandTrip}
      updatedAt="2026-12-01T00:00:00.000Z"
      role={role}
      status={status}
      members={[OWNER]}
      lockedIds={{ currencies: [], categories: [], wallets: ['ravi'], people: [] }}
    />,
  )

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).endsWith('/members') && init?.method === 'POST') {
        const added: Member = {
          email: 'bob@gmail.com',
          userId: null,
          role: 'member',
          personId: 'ravi',
        }
        return Response.json({ members: [OWNER, added] }, { status: 201 })
      }
      return Response.json(
        { error: 'Expenses still use wallet "ravi". Rename it instead of removing it.' },
        { status: 409 },
      )
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('TripSettings', () => {
  it('lets the owner invite a companion as one of the travellers', async () => {
    renderSettings('owner')
    fireEvent.change(people().getByLabelText('Their Gmail address'), {
      target: { value: 'bob@gmail.com' },
    })
    fireEvent.change(people().getByLabelText('They are'), { target: { value: 'ravi' } })
    fireEvent.click(people().getByText('Invite'))

    expect(await people().findByText('bob@gmail.com')).toBeTruthy()
    const [url, init] = vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/trips/t1/members')
    expect(JSON.parse(String(init.body))).toEqual({ email: 'bob@gmail.com', personId: 'ravi' })
  })

  it('shows members the list but no invite form or remove buttons', () => {
    renderSettings('member')
    expect(people().getByText('me@gmail.com')).toBeTruthy()
    expect(people().queryByLabelText('Their Gmail address')).toBeNull()
    expect(people().queryByText('Remove')).toBeNull()
  })

  it('explains why a save was refused', async () => {
    renderSettings('owner')
    fireEvent.click(screen.getByText('Save changes'))
    expect(
      await screen.findByText(
        'Expenses still use wallet "ravi". Rename it instead of removing it.',
      ),
    ).toBeTruthy()
  })

  it('keeps an archived trip read-only', () => {
    renderSettings('owner', 'archived')
    expect(screen.getByText(/This trip is archived/)).toBeTruthy()
    expect(screen.queryByText('Save changes')).toBeNull()
  })

  it('saves against the newest version after the page refreshes', async () => {
    const view = renderSettings('owner')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ updatedAt: '2026-12-03T00:00:00.000Z' })),
    )
    view.rerender(
      <TripSettings
        tripId="t1"
        trip={thailandTrip}
        updatedAt="2026-12-02T00:00:00.000Z"
        role="owner"
        status="active"
        members={[OWNER]}
        lockedIds={{ currencies: [], categories: [], wallets: [], people: [] }}
      />,
    )
    fireEvent.click(screen.getByText('Save changes'))
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled())
    const [, init] = vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit]
    expect((JSON.parse(String(init.body)) as { updatedAt: string }).updatedAt).toBe(
      '2026-12-02T00:00:00.000Z',
    )
  })

  it('hides member changes on an archived trip', () => {
    renderSettings('owner', 'archived')
    expect(people().queryByLabelText('Their Gmail address')).toBeNull()
  })
})
