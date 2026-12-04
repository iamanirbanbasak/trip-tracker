import { describe, expect, it } from 'vitest'

import { currencyForLocale } from './currency'

describe('currencyForLocale', () => {
  it("picks the currency of the browser's region", () => {
    expect(currencyForLocale('en-IN')).toBe('INR')
    expect(currencyForLocale('en-GB')).toBe('GBP')
    expect(currencyForLocale('de-DE')).toBe('EUR')
    expect(currencyForLocale('ja-JP')).toBe('JPY')
    expect(currencyForLocale('pt-BR')).toBe('BRL')
    expect(currencyForLocale('zh-Hant-TW')).toBe('TWD')
  })

  it('falls back to US dollars when the region is missing or unknown', () => {
    expect(currencyForLocale('en')).toBe('USD')
    expect(currencyForLocale('xx-ZZ')).toBe('USD')
  })
})
