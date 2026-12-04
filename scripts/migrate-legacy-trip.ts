/**
 * For a database made by the single-trip version of this app: turns its
 * expenses into one trip in the multi-trip tables, in place. Read README
 * "Going live" first: take a Neon backup branch, rehearse on a branch, then
 * run for real.
 *
 *   DATABASE_URL=... npm run trip:migrate-legacy -- --trip <trip.json> \
 *     --owner <owner Gmail> --owner-person <traveller id> \
 *     [--member <Gmail> --member-person <traveller id>]          # dry run
 *   ... same command ... --apply                                  # for real
 *
 * Then `npm run db:migrate` again, so expenses.trip_id becomes required.
 */
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'

import { migrateLegacyTrip } from '../src/lib/server/migrate-legacy'
import { neonSql } from '../src/lib/server/sql'
import { tripSchema } from '../src/lib/trip/schema'

const required = (value: string | undefined, flag: string): string => {
  if (!value) throw new Error(`Pass ${flag}.`)
  return value
}

const main = async (): Promise<void> => {
  const { values } = parseArgs({
    options: {
      trip: { type: 'string' },
      owner: { type: 'string' },
      'owner-person': { type: 'string' },
      member: { type: 'string' },
      'member-person': { type: 'string' },
      apply: { type: 'boolean', default: false },
    },
  })
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL
  if (!url) throw new Error('Set DATABASE_URL first.')
  const file = required(values.trip, '--trip <the trip JSON file>')
  const trip = tripSchema.parse(JSON.parse(await readFile(file, 'utf8')))
  const report = await migrateLegacyTrip(neonSql(url), {
    trip,
    owner: {
      email: required(values.owner, '--owner <Gmail>'),
      personId: required(values['owner-person'], '--owner-person <traveller id>'),
    },
    member: values.member
      ? {
          email: values.member,
          personId: required(values['member-person'], '--member-person <traveller id>'),
        }
      : undefined,
    apply: values.apply,
  })
  const mode = values.apply ? 'Done' : 'Dry run (nothing written; add --apply)'
  console.log(
    `${mode}: trip ${report.tripId} ${report.created ? 'created' : 'already there'}, ` +
      `${report.expensesMoved} expense(s) ${values.apply ? 'moved' : 'to move'}.`,
  )
}

main().catch((error: unknown) => {
  console.error('Migration failed', error)
  process.exitCode = 1
})
