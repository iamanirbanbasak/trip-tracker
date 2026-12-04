import { describe, expect, it } from 'vitest'

import { thailandTrip as trip } from '../../../test/trips'
import {
  categoryLabel,
  categorySlot,
  personName,
  walletEntryCurrency,
  walletShortLabel,
} from './lookup'

describe('trip lookups', () => {
  it('finds names and labels by id', () => {
    expect(personName(trip, 'asha')).toBe('Asha')
    expect(categoryLabel(trip, 'transport')).toBe('Travel')
    expect(categorySlot(trip, 'transport')).toBe(2)
    expect(walletShortLabel(trip, 'reserve')).toBe('USD reserve')
  })

  it('starts each wallet on its entry currency', () => {
    expect(walletEntryCurrency(trip, 'card')).toBe('THB')
    expect(walletEntryCurrency(trip, 'reserve')).toBe('USD')
    expect(walletEntryCurrency(trip, 'asha')).toBe('THB')
  })

  it('falls back to the raw id for ids the trip no longer has', () => {
    expect(categoryLabel(trip, 'gone')).toBe('gone')
    expect(categorySlot(trip, 'gone')).toBe(8)
    expect(personName(trip, 'ghost')).toBe('ghost')
    expect(walletShortLabel(trip, 'old-wallet')).toBe('old-wallet')
  })
})
