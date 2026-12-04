import { tripDraftSchema, type TripDraft } from './draft'

/** Far more than any real itinerary; stops a runaway paste before parsing. */
export const MAX_ANSWER_CHARS = 200_000

export type ParsedAnswer = { ok: true; draft: TripDraft } | { ok: false; problems: string[] }

const NOT_TRIP = "That doesn't look like the trip data. Ask the AI to answer with the JSON only."

/** The end of the balanced `{…}` starting at `start`, skipping braces in strings; -1 if none. */
const objectEnd = (text: string, start: number): number => {
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') depth += 1
    else if (ch === '}') {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return -1
}

type Found = { kind: 'json'; value: unknown } | { kind: 'cut-off' } | { kind: 'none' }

/**
 * The first `{…}` in the text that is valid JSON, so an answer wrapped in fences
 * or chatter (even chatter with braces in it) still reads.
 */
const findJson = (text: string): Found => {
  for (let start = text.indexOf('{'); start >= 0; start = text.indexOf('{', start + 1)) {
    const end = objectEnd(text, start)
    // Never closed: everything after it is inside it, so the answer stopped early.
    if (end < 0) return { kind: 'cut-off' }
    try {
      return { kind: 'json', value: JSON.parse(text.slice(start, end + 1)) }
    } catch (error: unknown) {
      // Not JSON (e.g. "{trip}" in a sentence): try the next brace.
      if (!(error instanceof SyntaxError)) throw error
    }
  }
  return { kind: 'none' }
}

/** AI chats write null for "unknown"; the draft treats a missing field the same way. */
const withoutNulls = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutNulls)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v !== null)
      .map(([k, v]) => [k, withoutNulls(v)]),
  )
}

const describePath = (path: readonly PropertyKey[]): string =>
  path.map(String).join('.') || 'answer'

/** Read what the AI chat answered into a draft, or say plainly what's wrong with it. */
export const parseAiAnswer = (text: string): ParsedAnswer => {
  if (text.length > MAX_ANSWER_CHARS) {
    return { ok: false, problems: ['That answer is too long to be one trip. Paste just the JSON.'] }
  }
  const found = findJson(text)
  if (found.kind === 'none') return { ok: false, problems: [NOT_TRIP] }
  if (found.kind === 'cut-off') {
    return {
      ok: false,
      problems: [
        'The answer looks cut off before the end. Ask the AI to send the whole JSON again.',
      ],
    }
  }
  const value = withoutNulls(found.value)
  const result = tripDraftSchema.safeParse(value)
  if (!result.success) {
    return {
      ok: false,
      problems: result.error.issues.map((i) => `${describePath(i.path)} — ${i.message}`),
    }
  }
  if (!result.data.days.some((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date))) {
    return { ok: false, problems: ['days — every date must be written as YYYY-MM-DD.'] }
  }
  return { ok: true, draft: result.data }
}
