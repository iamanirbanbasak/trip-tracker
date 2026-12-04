import { describe, expect, it } from 'vitest'

import { emergencyNumbersFor } from './emergency'

describe('emergencyNumbersFor', () => {
  it('knows single national numbers', () => {
    expect(emergencyNumbersFor('US')).toEqual([{ label: 'Emergency', number: '911' }])
    expect(emergencyNumbersFor('AU')).toEqual([{ label: 'Emergency', number: '000' }])
  })

  it('uses 112 across the EU and its neighbours', () => {
    for (const code of ['DE', 'FR', 'ES', 'IT', 'NO', 'CH']) {
      expect(emergencyNumbersFor(code)?.[0]).toEqual({ label: 'Emergency', number: '112' })
    }
  })

  it('lists separate services where a country has them', () => {
    expect(emergencyNumbersFor('EG')).toContainEqual({ label: 'Tourist Police', number: '126' })
    expect(emergencyNumbersFor('JP')).toEqual([
      { label: 'Police', number: '110' },
      { label: 'Ambulance & fire', number: '119' },
    ])
  })

  it('says nothing rather than guess for a country it has no checked list for', () => {
    expect(emergencyNumbersFor('ZZ')).toBeNull()
    expect(emergencyNumbersFor('lk')).toBeNull()
  })
})
