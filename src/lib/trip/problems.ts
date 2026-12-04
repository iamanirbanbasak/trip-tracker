import type { z } from 'zod'

import { tripCrossIssues, tripSchema } from './schema'

const SECTIONS: Record<string, string> = {
  days: 'Day',
  people: 'Traveller',
  wallets: 'Wallet',
  currencies: 'Currency',
  categories: 'Category',
  legs: 'Journey',
  stays: 'Stay',
}

const TOP: Record<string, string> = {
  name: 'Trip name',
  homeTimeZone: 'Home time zone',
  homeCurrency: 'Home currency',
  budget: 'Budget',
  countryCodes: 'Countries',
  zoneNames: 'Zone names',
}

/** Field names as the editor labels them. */
const FIELDS: Record<string, string> = {
  rateToHome: 'rate',
  shortLabel: 'short name',
  label: 'name',
  opening: 'opening amount',
  entryCurrency: 'spends start in',
  currency: 'currency',
  owner: 'belongs to',
  timeZone: 'time zone',
  at: 'time',
  text: 'what happens',
  checkIn: 'check in',
  checkOut: 'check out',
  checkOutDate: 'check-out date',
  departAt: 'departs',
  arriveAt: 'arrives',
  departZone: 'departs: time zone',
  arriveZone: 'arrives: time zone',
  nights: 'nights',
  low: 'low',
  high: 'high',
}

const field = (key: string | undefined, inItem: boolean): string | undefined => {
  if (key === undefined) return undefined
  if (inItem && key === 'label') return 'shown as'
  return FIELDS[key] ?? key
}

/** `days.1.items.0.text` → `Day 2, item 1: what happens`; `name` → `Trip name`. */
const describePath = (path: readonly PropertyKey[]): string => {
  const [head, index, ...rest] = path.map(String)
  const section = SECTIONS[head]
  if (!section) {
    const top = TOP[head] ?? head ?? 'Trip'
    const sub = field(index, false)
    return sub ? `${top}: ${sub}` : top
  }
  if (index === undefined || Number.isNaN(Number(index))) return section
  let label = `${section} ${Number(index) + 1}`
  let tail = rest
  const inItem = head === 'days' && rest[0] === 'items' && rest[1] !== undefined
  if (inItem) {
    label += `, item ${Number(rest[1]) + 1}`
    tail = rest.slice(2)
  }
  const name = field(tail[0], inItem)
  return name ? `${label}: ${name}` : label
}

/** Zod's wording, said the way a person would. */
const plain = (issue: z.core.$ZodIssue): string => {
  if (issue.code === 'invalid_type' && issue.expected === 'number') return 'enter a number'
  if (issue.code === 'too_small') {
    if (issue.origin === 'string' && Number(issue.minimum) <= 1) return 'can’t be empty'
    if (issue.origin === 'number') {
      return issue.inclusive
        ? `must be ${issue.minimum} or more`
        : `must be more than ${issue.minimum}`
    }
    if (issue.origin === 'array') return `add at least ${issue.minimum}`
  }
  if (issue.code === 'too_big' && issue.origin === 'string') {
    return `keep it under ${issue.maximum} characters`
  }
  return issue.message
}

/** Plain sentences for what stops a draft from being a valid trip; empty when it is. */
export const tripProblems = (draft: unknown): string[] => {
  const result = tripSchema.safeParse(draft)
  if (result.success) return []
  const lines = result.error.issues.map((i) => `${describePath(i.path)} — ${plain(i)}`)
  // Cross-field rules only run once every field is valid; check them now as well.
  for (const issue of tripCrossIssues(draft)) {
    lines.push(`${describePath(issue.path)} — ${issue.message}`)
  }
  return [...new Set(lines)]
}
