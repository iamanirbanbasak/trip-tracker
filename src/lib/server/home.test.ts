import { describe, expect, it } from 'vitest'

import { homeDestination } from './home'

const trip = (id: string, status: 'active' | 'archived') => ({
  id,
  name: id,
  status,
  role: 'owner' as const,
  firstDay: '2026-11-22',
  lastDay: '2026-12-02',
  updatedAt: '2026-12-01T00:00:00.000Z',
})

describe('homeDestination', () => {
  it('opens the latest active trip, else the list of trips, else a new trip', () => {
    expect(homeDestination([trip('a', 'archived'), trip('b', 'active')])).toBe('/t/b')
    expect(homeDestination([trip('a', 'archived')])).toBe('/trips')
    expect(homeDestination([])).toBe('/new')
  })
})
