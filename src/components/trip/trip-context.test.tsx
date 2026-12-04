// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { thailandTrip } from '../../../test/trips'
import { TripProvider, useTripMeta } from './trip-context'

function ShowMeta() {
  const meta = useTripMeta()
  return <p>{`${meta.tripId} ${meta.role} ${meta.personId} ${meta.status}`}</p>
}

describe('useTripMeta', () => {
  it('returns who you are on this trip', () => {
    render(
      <TripProvider
        trip={thailandTrip}
        meta={{ tripId: 't1', role: 'member', personId: 'ravi', status: 'active' }}
      >
        <ShowMeta />
      </TripProvider>,
    )
    expect(screen.getByText('t1 member ravi active')).toBeTruthy()
  })
})
