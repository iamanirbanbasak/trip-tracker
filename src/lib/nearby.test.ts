import { describe, expect, it } from 'vitest'

import { mapsSearchUrl, walkingDirectionsUrl } from './nearby'

/** BTS Ratchathewi, next to Lotus Garden Hostel. */
const here = { lat: 13.751861, lon: 100.531552 }

describe('mapsSearchUrl', () => {
  it('centres the search on where you are, at street zoom', () => {
    expect(mapsSearchUrl('7-Eleven', here)).toBe(
      'https://www.google.com/maps/search/7-Eleven/@13.75186,100.53155,16z',
    )
  })

  it('encodes queries with spaces', () => {
    expect(mapsSearchUrl('Thai massage', here)).toContain('/search/Thai%20massage/@')
  })

  it("falls back to Google Maps' own location when the app has none", () => {
    expect(mapsSearchUrl('public toilet', null)).toBe(
      'https://www.google.com/maps/search/?api=1&query=public%20toilet',
    )
  })
})

describe('walkingDirectionsUrl', () => {
  it('asks for walking directions to the address', () => {
    const url = new URL(walkingDirectionsUrl('12 Example Road, Bangkok'))
    expect(url.searchParams.get('destination')).toBe('12 Example Road, Bangkok')
    expect(url.searchParams.get('travelmode')).toBe('walking')
  })
})
