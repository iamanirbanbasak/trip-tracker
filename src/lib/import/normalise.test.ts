import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { tripSchema, type Trip } from '../trip/schema'
import { tripDraftSchema, type TripDraft } from './draft'
import { draftToTrip } from './normalise'

const goa = (): TripDraft =>
  tripDraftSchema.parse(
    JSON.parse(
      readFileSync(
        path.resolve(import.meta.dirname, '../../../test/fixtures/goa-draft.json'),
        'utf8',
      ),
    ),
  )

const FALLBACK = { homeTimeZone: 'Asia/Kolkata', homeCurrency: 'INR', travellerName: 'Me' }

/** Fill the rates the person types in, then the trip must be valid. */
const withRates = (trip: Trip): Trip => ({
  ...trip,
  currencies: trip.currencies.map((c) =>
    Number.isNaN(c.rateToHome) ? { ...c, rateToHome: 2 } : c,
  ),
})

describe('draftToTrip', () => {
  it('turns a clean draft into a valid trip', () => {
    const { trip, checks } = draftToTrip(goa(), FALLBACK)
    expect(tripSchema.safeParse(trip).success).toBe(true)
    expect(trip.people.map((p) => p.id)).toEqual(['asha-rao', 'dev'])
    expect(trip.days[0].items.map((i) => [i.label, i.at])).toEqual([
      ['06:10', 370],
      ['Evening', 1080],
    ])
    expect(trip.stays[0]).toMatchObject({
      nights: ['2027-01-10', '2027-01-11'],
      checkOutDate: '2027-01-12',
    })
    expect(trip.legs[0].arriveAt).toBe('2027-01-10T03:25:00.000Z')
    expect(checks).toContain('Day 2, item 1: Basilica of Bom Jesus (from "morning: churches")')
  })

  it('asks for a rate for every currency other than home', () => {
    const draft = { ...goa(), spendCurrencies: ['thb', 'INR'] }
    const { trip, checks } = draftToTrip(draft, FALLBACK)
    const thb = trip.currencies.find((c) => c.code === 'THB')
    expect(thb?.rateToHome).toBeNaN()
    expect(checks).toContain('Set the rate for THB in Currencies.')
    expect(tripSchema.safeParse(withRates(trip)).success).toBe(true)
  })

  it('fixes what it can and says so, instead of refusing', () => {
    const draft = goa()
    draft.days = [{ ...draft.days[1], place: undefined, timeZone: 'Mars/Base' }, draft.days[0]]
    const { trip, checks } = draftToTrip(draft, FALLBACK)
    expect(tripSchema.safeParse(trip).success).toBe(true)
    expect(trip.days.map((d) => d.date)).toEqual(['2027-01-10', '2027-01-11'])
    expect(trip.days[1]).toMatchObject({ place: 'To be decided', timeZone: 'Asia/Kolkata' })
    expect(checks).toEqual(
      expect.arrayContaining([
        'Days were out of order; they are now sorted by date.',
        'Day 2: unknown time zone "Mars/Base", using Asia/Kolkata.',
        'Day 2: no place given.',
      ]),
    )
  })

  it('gets an overnight journey across zones right', () => {
    const draft = goa()
    draft.legs = [
      {
        kind: 'flight',
        label: 'EK 74',
        from: 'Paris',
        to: 'Dubai',
        departDate: '2027-01-10',
        departTime: '23:30',
        departTimeZone: 'Europe/Paris',
        arriveDate: '2027-01-11',
        arriveTime: '06:00',
        arriveTimeZone: 'Asia/Dubai',
      },
    ]
    const { trip } = draftToTrip(draft, FALLBACK)
    expect(trip.legs[0]).toMatchObject({
      departAt: '2027-01-10T22:30:00.000Z',
      arriveAt: '2027-01-11T02:00:00.000Z',
    })
  })

  it('uses the fallback traveller when the itinerary names nobody', () => {
    const { trip } = draftToTrip({ ...goa(), travellers: [] }, FALLBACK)
    expect(trip.people).toEqual([{ id: 'me', name: 'Me' }])
  })

  it('gives cash pots the local currency when the trip spends abroad', () => {
    const { trip } = draftToTrip({ ...goa(), spendCurrencies: ['THB'] }, FALLBACK)
    expect(trip.wallets.find((w) => w.id === 'asha-rao-cash')?.currency).toBe('THB')
    expect(trip.wallets.find((w) => w.id === 'card')).toMatchObject({
      currency: 'INR',
      entryCurrency: 'THB',
    })
  })

  it('reads afternoon, 12-hour and ranged times', () => {
    const draft = goa()
    draft.days[0].items = [
      { label: 'Late afternoon', text: 'Fort' },
      { time: '7:30 PM', text: 'Dinner' },
      { label: '9:00–14:30', text: 'Market' },
    ]
    const { trip } = draftToTrip(draft, FALLBACK)
    expect(trip.days[0].items.map((i) => [i.text, i.at])).toEqual([
      ['Market', 540],
      ['Fort', 840],
      ['Dinner', 1170],
    ])
  })

  it('says when a stay loses nights to another stay', () => {
    const draft = goa()
    draft.stays = [
      ...draft.stays,
      { name: 'Second Inn', address: 'Panaji', firstNight: '2027-01-11', lastNight: '2027-01-11' },
    ]
    const { trip, checks } = draftToTrip(draft, FALLBACK)
    expect(trip.stays.map((s) => s.name)).toEqual(['Sea Breeze Inn'])
    expect(checks).toContain(
      'Second Inn: all its nights are already covered by another stay, so it was left out.',
    )
  })

  it('shortens a very long trip name and says so', () => {
    const { trip, checks } = draftToTrip({ ...goa(), name: 'G'.repeat(120) }, FALLBACK)
    expect(trip.name).toHaveLength(80)
    expect(checks).toContain('The trip name was shortened to 80 characters.')
  })

  it('notes a home currency it could not read', () => {
    const { checks } = draftToTrip({ ...goa(), homeCurrency: 'Rupees' }, FALLBACK)
    expect(checks).toContain('Couldn’t read the home currency "Rupees", using INR.')
  })

  it('keeps the country of each day', () => {
    const draft = goa()
    draft.days[1] = { ...draft.days[1], countryCode: 'in' }
    draft.days[0] = { ...draft.days[0], countryCode: 'India' }
    const { trip } = draftToTrip(draft, FALLBACK)
    expect(trip.days[1].countryCode).toBe('IN')
    expect(trip.days[0].countryCode).toBeUndefined()
  })
})
