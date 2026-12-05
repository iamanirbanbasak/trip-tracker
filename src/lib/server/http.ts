import 'server-only'

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { ExpenseNotFoundError, StorageNotConfiguredError } from './store'
import { ArchivedTripError, LastOwnerError, StaleTripError } from './trip-store'

export type Parsed<T> = { ok: true; value: T } | { ok: false; response: NextResponse }

/**
 * The largest request body accepted. A real trip is tens of kilobytes; this keeps one
 * request from filling the free database.
 */
export const MAX_BODY_BYTES = 256 * 1024

/**
 * Read and validate a JSON body: 413 when too large, 400 for unreadable JSON, 422 with
 * field errors otherwise.
 */
export const parseBody = async <S extends z.ZodType>(
  request: Request,
  schema: S,
  message = 'Check the details.',
): Promise<Parsed<z.output<S>>> => {
  let body: unknown
  try {
    const text = await request.text()
    if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'That is too large to save. Try a shorter trip or fewer details.' },
          { status: 413 },
        ),
      }
    }
    body = JSON.parse(text)
  } catch (error: unknown) {
    console.warn('Request with unreadable body', error)
    return { ok: false, response: NextResponse.json({ error: 'Invalid JSON.' }, { status: 400 }) }
  }
  const result = schema.safeParse(body)
  if (!result.success) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: message, issues: z.flattenError(result.error).fieldErrors },
        { status: 422 },
      ),
    }
  }
  return { ok: true, value: result.data }
}

/** Map domain errors to HTTP; anything unexpected is logged and reported as 500. */
export const errorResponse = (error: unknown): NextResponse => {
  if (error instanceof ExpenseNotFoundError) {
    return NextResponse.json({ error: 'That expense no longer exists.' }, { status: 404 })
  }
  if (error instanceof StaleTripError) {
    return NextResponse.json({ error: error.message, code: 'stale' }, { status: 409 })
  }
  if (error instanceof ArchivedTripError || error instanceof LastOwnerError) {
    return NextResponse.json({ error: error.message }, { status: 409 })
  }
  if (error instanceof StorageNotConfiguredError) {
    return NextResponse.json({ error: error.message }, { status: 503 })
  }
  console.error('Trip API failed', error)
  return NextResponse.json({ error: 'Could not reach the trip database.' }, { status: 500 })
}
