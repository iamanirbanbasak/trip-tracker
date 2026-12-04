import { describe, expect, it } from 'vitest'

import { GENERIC_PACK, THAILAND_PACK, nearbyPackFor, type NearbyPack } from './packs'

const searches = (pack: NearbyPack) => [
  ...(pack.highlight ? [pack.highlight] : []),
  ...pack.food,
  ...pack.essentials,
  ...pack.extras,
]

describe('nearbyPackFor', () => {
  it('uses the Thailand pack for a trip to Thailand', () => {
    expect(nearbyPackFor('TH').highlight?.id).toBe('seven-eleven')
    expect(nearbyPackFor('TH').emergencyNumbers[0]).toEqual({
      label: 'Tourist Police',
      number: '1155',
    })
  })

  it('falls back to the generic pack elsewhere', () => {
    expect(nearbyPackFor('FR').emergencyNumbers[0].number).toBe('112')
    expect(nearbyPackFor('FR').highlight).toBeUndefined()
    expect(nearbyPackFor(undefined).food).toBe(GENERIC_PACK.food)
  })

  it('uses the checked numbers of any country, or a safe note', () => {
    expect(nearbyPackFor('US').emergencyNumbers).toEqual([{ label: 'Emergency', number: '911' }])
    const unknown = nearbyPackFor('ZZ')
    expect(unknown.emergencyNumbers).toEqual([])
    expect(unknown.emergencyNote).toMatch(/112 works from most mobile phones/)
  })
})

describe.each([
  ['Thailand', THAILAND_PACK],
  ['generic', GENERIC_PACK],
])('the %s pack', (_name, pack) => {
  it('has a unique id and a query for every button', () => {
    const all = searches(pack)
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length)
    expect(all.every((s) => s.query.trim().length > 0)).toBe(true)
  })
})

it('gives every Thailand essential a local tip', () => {
  expect(THAILAND_PACK.essentials.every((s) => s.tip && s.tip.length > 0)).toBe(true)
})
