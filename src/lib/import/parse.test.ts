import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { MAX_ANSWER_CHARS, parseAiAnswer } from './parse'

const goa = readFileSync(
  path.resolve(import.meta.dirname, '../../../test/fixtures/goa-draft.json'),
  'utf8',
)

describe('parseAiAnswer', () => {
  it('reads a plain JSON answer', () => {
    const result = parseAiAnswer(goa)
    expect(result.ok && result.draft.name).toBe('Goa long weekend')
  })

  it('reads JSON wrapped in fences and chatter', () => {
    const chatty = `Sure! Here is your trip:\n\n\`\`\`json\n${goa}\n\`\`\`\n\nLet me know if you need changes.`
    const result = parseAiAnswer(chatty)
    expect(result.ok && result.draft.days).toHaveLength(2)
  })

  it('says plainly when the answer is not trip data', () => {
    const result = parseAiAnswer('I can only help with that if you upload the PDF again.')
    expect(result).toEqual({
      ok: false,
      problems: ["That doesn't look like the trip data. Ask the AI to answer with the JSON only."],
    })
  })

  it('names fields the answer got wrong', () => {
    const broken = JSON.parse(goa) as { days: { date: string; items: unknown[] }[] }
    broken.days = []
    const result = parseAiAnswer(JSON.stringify(broken))
    expect(result.ok).toBe(false)
    expect(!result.ok && result.problems[0]).toMatch(/^days — /)
  })

  it('refuses a paste too large to be one trip', () => {
    const result = parseAiAnswer('x'.repeat(MAX_ANSWER_CHARS + 1))
    expect(!result.ok && result.problems[0]).toMatch(/too long/)
  })

  it('copes with braces inside strings', () => {
    const tricky = JSON.parse(goa) as { name: string }
    tricky.name = 'Goa {and} more'
    const result = parseAiAnswer(`Here: ${JSON.stringify(tricky)} done`)
    expect(result.ok && result.draft.name).toBe('Goa {and} more')
  })

  it('needs at least one day with a readable date', () => {
    const undated = JSON.parse(goa) as { days: { date: string }[] }
    undated.days = undated.days.map((d) => ({ ...d, date: 'next Friday' }))
    const result = parseAiAnswer(JSON.stringify(undated))
    expect(!result.ok && result.problems[0]).toMatch(/YYYY-MM-DD/)
  })

  it('treats null as "not known"', () => {
    const withNulls = JSON.parse(goa) as Record<string, unknown> & {
      days: Record<string, unknown>[]
    }
    withNulls.homeCurrency = null
    withNulls.days[0].place = null
    withNulls.days[0].title = null
    const result = parseAiAnswer(JSON.stringify(withNulls))
    expect(result.ok).toBe(true)
  })

  it('skips a brace in the chatter before the JSON', () => {
    const result = parseAiAnswer(`Here is your {trip}:\n${goa}`)
    expect(result.ok && result.draft.name).toBe('Goa long weekend')
  })

  it('says when the answer was cut off', () => {
    const result = parseAiAnswer(goa.slice(0, 300))
    expect(!result.ok && result.problems[0]).toMatch(/cut off/)
  })

  it('shortens an overlong quote instead of failing', () => {
    const long = JSON.parse(goa) as { days: { items: Record<string, unknown>[] }[] }
    long.days[0].items[0].sourceQuote = 'q'.repeat(500)
    expect(parseAiAnswer(JSON.stringify(long)).ok).toBe(true)
  })
})
