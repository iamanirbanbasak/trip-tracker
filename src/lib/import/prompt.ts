import { z } from 'zod'

import { tripDraftSchema } from './draft'

const SCHEMA = JSON.stringify(z.toJSONSchema(tripDraftSchema, { io: 'input' }), null, 2)

/**
 * The text someone pastes into their own AI chat together with their itinerary.
 * It asks for one JSON object in the draft's shape, and nothing private.
 */
export const importPrompt =
  (): string => `You are helping me load my travel itinerary into a trip app.
Read the itinerary I attach or paste below and answer with only one JSON object that follows this JSON Schema. No explanations, no markdown, just the JSON.

Rules:
- Dates are YYYY-MM-DD. Times are 24-hour HH:MM in the local time of the place they happen.
- Time zones are IANA names such as "Asia/Kolkata" or "Europe/Paris".
- One entry in "days" for every date of the trip, in order, with what happens that day as "items".
- Put every flight, train, bus or ferry in "legs", with the local departure and arrival date, time and time zone.
- Put every hotel or place to sleep in "stays", with the first and last night slept there.
- If something is unclear, make your best guess and set "needsReview": true, with a short "sourceQuote" from the itinerary.
- Never include passport numbers, visa numbers, ticket numbers, PNRs or any booking reference or confirmation number.
- Leave out exchange rates and prices; I'll add the money myself.

JSON Schema:
${SCHEMA}

My itinerary:
`

/** Sent back to the same chat when an answer couldn't be read. */
export const fixUpPrompt = (problems: readonly string[]): string =>
  `The trip app couldn't use your answer. Problems:
${problems.map((p) => `- ${p}`).join('\n')}

Please fix these and send the whole JSON object again, and nothing else.`
