import { minutesToTime, zonedIso } from '../dates'
import {
  isValidTimeZone,
  type Leg,
  type PlanItem,
  type Stay,
  type Trip,
  type TripDay,
} from '../trip/schema'
import { CATEGORY_DEFAULTS } from '../trip-config'
import { datesBetween, minutesOf, nextDate } from '../trip/calendar'
import { defaultWallets, slugId } from '../trip/defaults'
import type { DraftDay, TripDraft } from './draft'

export interface ImportFallback {
  homeTimeZone: string
  homeCurrency: string
  travellerName: string
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const CODE = /^[A-Z]{3}$/

/** Rough start times for words itineraries use instead of a clock. */
const WORD_TIMES: [RegExp, number][] = [
  [/afternoon/i, 14 * 60],
  [/morning|breakfast|sunrise/i, 8 * 60],
  [/\bnoon\b|lunch|midday/i, 12 * 60],
  [/evening|sunset|dinner/i, 18 * 60],
  [/night|late/i, 21 * 60],
]

/** The first clock time in some text: `19:30`, `7:30 PM`, `~11:00`, `9:00–14:30` → minutes. */
const clockIn = (text: string | null | undefined): number | null => {
  const match = text ? /(\d{1,2}):(\d{2})\s*([ap])?\.?m?\.?/i.exec(text) : null
  if (!match) return null
  let hours = Number(match[1])
  const minutes = Number(match[2])
  const half = match[3]?.toLowerCase()
  if (half === 'p' && hours < 12) hours += 12
  if (half === 'a' && hours === 12) hours = 0
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null
}

/** Minutes after midnight for an item: its clock time, one in its label, or a word like "Evening". */
const startOf = (
  time: string | null | undefined,
  label: string | undefined,
  previous: number,
): number => {
  const exact = clockIn(time) ?? clockIn(label)
  if (exact !== null) return exact
  const word = WORD_TIMES.find(([re]) => label && re.test(label))
  return word ? word[1] : previous
}

/**
 * Turn what an AI read from an itinerary into a trip the app can use. It never
 * refuses: it fixes what it safely can and lists every fix and guess in
 * `checks`, for the person to look at on the review screen. Exchange rates are
 * left empty (NaN) on purpose, so saving waits until the person enters them.
 */
export const draftToTrip = (
  draft: TripDraft,
  fallback: ImportFallback,
): { trip: Trip; checks: string[] } => {
  const checks: string[] = []

  let homeTimeZone = fallback.homeTimeZone
  if (draft.homeTimeZone && isValidTimeZone(draft.homeTimeZone)) homeTimeZone = draft.homeTimeZone
  else if (draft.homeTimeZone) {
    checks.push(`Unknown home time zone "${draft.homeTimeZone}", using ${homeTimeZone}.`)
  }
  const zone = (value: string | undefined, where: string, fallbackZone: string): string => {
    if (!value) return fallbackZone
    if (isValidTimeZone(value)) return value
    checks.push(`${where}: unknown time zone "${value}", using ${fallbackZone}.`)
    return fallbackZone
  }

  const draftHome = draft.homeCurrency?.trim().toUpperCase()
  const homeCurrency = draftHome && CODE.test(draftHome) ? draftHome : fallback.homeCurrency
  if (draft.homeCurrency && homeCurrency !== draftHome) {
    checks.push(`Couldn’t read the home currency "${draft.homeCurrency}", using ${homeCurrency}.`)
  }
  const spend = [...new Set(draft.spendCurrencies.map((c) => c.trim().toUpperCase()))].filter(
    (c) => CODE.test(c) && c !== homeCurrency,
  )
  // Abroad, spends are logged in the local currency, so cash pots start in it.
  const currencies = [
    { code: homeCurrency, rateToHome: 1, entry: spend.length === 0 },
    ...spend.map((code) => ({ code, rateToHome: Number.NaN, entry: true })),
  ]
  spend.forEach((code) => checks.push(`Set the rate for ${code} in Currencies.`))

  const names =
    draft.travellers.length > 0 ? draft.travellers.map((t) => t.name) : [fallback.travellerName]
  const people = names.reduce<{ id: string; name: string }[]>(
    (list, name) => [
      ...list,
      {
        id: slugId(
          name,
          list.map((p) => p.id),
        ),
        name,
      },
    ],
    [],
  )

  // Days: valid dates only, sorted, one per date.
  const valid = draft.days.filter((d) => {
    if (DATE.test(d.date)) return true
    checks.push(`Skipped a day with an unreadable date "${d.date}".`)
    return false
  })
  const sorted = [...valid].sort((a, b) => a.date.localeCompare(b.date))
  if (sorted.some((d, i) => d !== valid[i]))
    checks.push('Days were out of order; they are now sorted by date.')
  const merged: DraftDay[] = []
  for (const day of sorted) {
    const last = merged[merged.length - 1]
    if (last && last.date === day.date) {
      merged[merged.length - 1] = { ...last, items: [...last.items, ...day.items] }
      checks.push(`${day.date} appeared twice; its plans are now one day.`)
    } else merged.push(day)
  }

  const days: TripDay[] = merged.map((d, i) => {
    const where = `Day ${i + 1}`
    const timeZone = zone(d.timeZone, where, homeTimeZone)
    const upper = d.countryCode?.trim().toUpperCase()
    const country = upper && /^[A-Z]{2}$/.test(upper) ? upper : undefined
    if (!d.place) checks.push(`${where}: no place given.`)
    let previous = 9 * 60
    const items = d.items
      .map((item) => {
        const at = startOf(item.time, item.label, previous)
        previous = at
        const clock = clockIn(item.time)
        const label = item.label || (clock !== null ? minutesToTime(clock) : 'Anytime')
        const itemZone = item.timeZone && isValidTimeZone(item.timeZone) ? item.timeZone : undefined
        if (item.timeZone && !itemZone) {
          checks.push(`${where}: unknown time zone "${item.timeZone}" on "${item.text}", ignored.`)
        }
        return {
          item,
          plan: { label, at, text: item.text, ...(itemZone ? { timeZone: itemZone } : {}) },
        }
      })
      .sort((a, b) => a.plan.at - b.plan.at)
    items.forEach(({ item }, j) => {
      if (!item.needsReview) return
      const quote = item.sourceQuote ? ` (from "${item.sourceQuote}")` : ''
      checks.push(`${where}, item ${j + 1}: ${item.text}${quote}`)
    })
    return {
      date: d.date,
      title: d.title || where,
      place: d.place || 'To be decided',
      timeZone,
      ...(country ? { countryCode: country } : {}),
      items: items.map(({ plan }): PlanItem => plan),
    }
  })
  if (days.length === 0) {
    throw new Error('A trip draft needs at least one day with a readable date')
  }

  const legs: Leg[] = []
  for (const leg of draft.legs) {
    const departZone = zone(leg.departTimeZone, leg.label, homeTimeZone)
    const arriveZone = zone(leg.arriveTimeZone, leg.label, homeTimeZone)
    const times = [leg.departDate, leg.departTime, leg.arriveDate, leg.arriveTime]
    if (
      !DATE.test(times[0]) ||
      !DATE.test(times[2]) ||
      minutesOf(times[1]) === null ||
      minutesOf(times[3]) === null
    ) {
      checks.push(
        `${leg.label}: dates or times unreadable, so it was left out. Add it in Journeys.`,
      )
      continue
    }
    const departAt = zonedIso(leg.departDate, leg.departTime, departZone)
    const arriveAt = zonedIso(leg.arriveDate, leg.arriveTime, arriveZone)
    if (arriveAt < departAt)
      checks.push(`${leg.label}: it lands before it leaves; check the times.`)
    else if (leg.needsReview) checks.push(`${leg.label}: check the times.`)
    legs.push({
      kind: leg.kind,
      label: leg.label,
      from: leg.from,
      to: leg.to,
      departAt,
      departZone,
      arriveAt,
      arriveZone,
      ...(leg.note ? { note: leg.note } : {}),
    })
  }

  const tripDates = new Set(days.map((d) => d.date))
  const stays: Stay[] = []
  for (const stay of draft.stays) {
    const nights = datesBetween(stay.firstNight, stay.lastNight).filter((n) => tripDates.has(n))
    if (nights.length === 0) {
      checks.push(`${stay.name}: its nights aren't trip days, so it was left out. Add it in Stays.`)
      continue
    }
    if (stay.needsReview) checks.push(`${stay.name}: check the dates.`)
    stays.push({
      id: slugId(
        stay.name,
        stays.map((s) => s.id),
      ),
      name: stay.name,
      area: stay.area ?? '',
      address: stay.address,
      nights,
      checkIn: stay.checkIn ?? '14:00',
      checkOut: stay.checkOut ?? '11:00',
      checkOutDate: nextDate(nights[nights.length - 1]),
      ...(stay.phone ? { phone: stay.phone } : {}),
      room: stay.room ?? '',
      perks: stay.notes ?? '',
      watchOut: '',
    })
  }
  // One stay per night: a later stay gives up nights an earlier one already covers.
  const taken = new Set<string>()
  const separate: Stay[] = []
  for (const stay of stays) {
    const nights = stay.nights.filter((n) => !taken.has(n))
    nights.forEach((n) => taken.add(n))
    if (nights.length === 0) {
      checks.push(
        `${stay.name}: all its nights are already covered by another stay, so it was left out.`,
      )
      continue
    }
    if (nights.length < stay.nights.length) {
      checks.push(`${stay.name}: shares nights with another stay; check its dates.`)
    }
    separate.push({ ...stay, nights, checkOutDate: nextDate(nights[nights.length - 1]) })
  }

  const MAX_NAME = 80
  const name = draft.name.slice(0, MAX_NAME)
  if (name !== draft.name) checks.push(`The trip name was shortened to ${MAX_NAME} characters.`)

  const trip: Trip = {
    schemaVersion: 1,
    name,
    homeTimeZone,
    homeCurrency,
    zoneNames: {},
    people,
    currencies,
    wallets: defaultWallets({ people, currencies, homeCurrency }),
    categories: CATEGORY_DEFAULTS.map((c) => ({ ...c })),
    legs,
    days,
    stays: separate,
    countryCodes: [...new Set(draft.countryCodes.map((c) => c.trim().toUpperCase()))].filter((c) =>
      /^[A-Z]{2}$/.test(c),
    ),
  }
  return { trip, checks }
}
