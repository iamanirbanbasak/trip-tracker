import { describe, expect, it } from 'vitest'

import { blankTrip, defaultWallets, slugId } from './defaults'
import { tripSchema } from './schema'

const goa = () =>
  blankTrip({
    name: 'Goa',
    homeTimeZone: 'Asia/Kolkata',
    homeCurrency: 'INR',
    travellerName: 'Asha Rao',
    startDate: '2027-01-10',
  })

describe('blankTrip', () => {
  it('is a valid trip ready to fill in', () => {
    const trip = goa()
    expect(tripSchema.safeParse(trip).success).toBe(true)
    expect(trip.people).toEqual([{ id: 'asha-rao', name: 'Asha Rao' }])
    expect(trip.days).toHaveLength(1)
    expect(trip.days[0]).toMatchObject({ date: '2027-01-10', timeZone: 'Asia/Kolkata' })
    expect(trip.wallets.map((w) => w.id)).toEqual(['asha-rao-cash', 'card'])
  })
})

const cash = (id: string, name: string) => ({
  id: `${id}-cash`,
  label: `${name}'s cash`,
  shortLabel: `${name} cash`,
  currency: 'THB',
  opening: null,
  owner: id,
})

describe('defaultWallets', () => {
  it('gives each traveller a cash pot in the main currency and shares a card', () => {
    const wallets = defaultWallets({
      people: [
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B' },
      ],
      currencies: [
        { code: 'INR', rateToHome: 1, entry: false },
        { code: 'THB', rateToHome: 2.85, entry: true },
      ],
      homeCurrency: 'INR',
    })
    expect(wallets).toEqual([
      cash('a', 'A'),
      cash('b', 'B'),
      {
        id: 'card',
        label: 'Card',
        shortLabel: 'Card',
        currency: 'INR',
        entryCurrency: 'THB',
        opening: null,
        owner: null,
      },
    ])
  })
})

describe('slugId', () => {
  it('makes a short readable id that does not clash', () => {
    expect(slugId('Asha Rao', [])).toBe('asha-rao')
    expect(slugId('Asha Rao', ['asha-rao'])).toBe('asha-rao-2')
    expect(slugId('Asha Rao', ['asha-rao', 'asha-rao-2'])).toBe('asha-rao-3')
    expect(slugId('', [])).toBe('x')
    expect(slugId('Café Déjà', [])).toBe('cafe-deja')
  })
})
