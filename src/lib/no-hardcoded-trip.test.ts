import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC = path.resolve(import.meta.dirname, '..')

/** Country packs are meant to hold country-specific tips. */
const ALLOWED = new Set([path.join(SRC, 'lib', 'nearby', 'packs.ts')])

const FORBIDDEN =
  /ITINERARY|STAYS|PLANNED_CASH|LANDED_IN_|HOME_TIME_ZONE|TRIP_TIME_ZONE|INR_RATE|Travel card|Pattaya|India time|Thai time|[Rr]upee/

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)
    if (!/\.(ts|tsx)$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return []
    return ALLOWED.has(full) ? [] : [full]
  })

describe('trip-specific code', () => {
  it('has no trip-specific constants or copy left in src', () => {
    const offenders = sourceFiles(SRC).filter((file) => FORBIDDEN.test(readFileSync(file, 'utf8')))
    expect(offenders.map((f) => path.relative(SRC, f))).toEqual([])
  })
})
