import type { Trip } from '../trip/schema'
import { newTripId, normalizeEmail } from './identity'
import type { SqlTag } from './sql'

export interface Traveller {
  email: string
  /** The person in `trip.people` this account is. */
  personId: string
}

export interface MigrateOptions {
  trip: Trip
  owner: Traveller
  member?: Traveller
  /** Without it nothing is written; the report says what would happen. */
  apply: boolean
}

export interface MigrateReport {
  tripId: string
  created: boolean
  expensesMoved: number
}

/** Better Auth's user id for this email, if they have signed in before. */
const userIdFor = async (sql: SqlTag, email: string): Promise<string | null> => {
  const rows = await sql<{ id: string }>`
    SELECT id FROM "user" WHERE lower(email) = ${email.trim().toLowerCase()} LIMIT 1`
  return rows[0]?.id ?? null
}

/**
 * For databases from the single-trip version of the app: moves its data into
 * the multi-trip tables, in place:
 * creates the trip (or finds the one made by an earlier run), adds the owner
 * and companion as members (linked now if they've signed in, else when they
 * do), and gives every expense without a trip this trip. Safe to run again.
 */
export const migrateLegacyTrip = async (
  sql: SqlTag,
  { trip, owner, member, apply }: MigrateOptions,
): Promise<MigrateReport> => {
  for (const who of [owner, member]) {
    if (who && !trip.people.some((p) => p.id === who.personId)) {
      throw new Error(`"${who.personId}" is not one of the trip's travellers`)
    }
  }
  const ownerEmail = normalizeEmail(owner.email)
  // The trip an earlier run made: with this owner, or left without any member by an
  // interrupted run (so a rerun repairs it instead of making a second trip).
  const existing = await sql<{ id: string; owned: boolean }>`
    SELECT t.id, EXISTS (
      SELECT 1 FROM trip_members m WHERE m.trip_id = t.id AND m.role = 'owner'
    ) AS owned
    FROM trips t
    WHERE t.config->>'name' = ${trip.name}
      AND (
        EXISTS (SELECT 1 FROM trip_members m
          WHERE m.trip_id = t.id AND m.role = 'owner' AND m.email = ${ownerEmail})
        OR NOT EXISTS (SELECT 1 FROM trip_members m WHERE m.trip_id = t.id)
      )
    ORDER BY t.created_at LIMIT 1`
  const waiting = await sql<{ n: number }>`
    SELECT count(*)::int AS n FROM expenses WHERE trip_id IS NULL`
  const toMove = Number(waiting[0]?.n ?? 0)

  if (!apply) {
    return {
      tripId: existing[0]?.id ?? '(new)',
      created: existing.length === 0,
      expensesMoved: toMove,
    }
  }

  const ownerUser = await userIdFor(sql, owner.email)
  const now = new Date().toISOString()
  let tripId = existing[0]?.id
  const created = !tripId
  if (!tripId) {
    tripId = newTripId()
    // One statement: a trip never exists without its owner, even if the run stops here.
    await sql`
      WITH t AS (
        INSERT INTO trips (id, owner_id, config, schema_version, created_at, updated_at)
        VALUES (${tripId}, ${ownerUser ?? `pending:${ownerEmail}`},
          ${JSON.stringify(trip)}::jsonb, ${trip.schemaVersion}, ${now}, ${now})
        RETURNING id
      )
      INSERT INTO trip_members (trip_id, email, user_id, role, person_id, last_opened_at)
      SELECT id, ${ownerEmail}, ${ownerUser}, 'owner', ${owner.personId}, ${now} FROM t`
  } else if (!existing[0].owned) {
    await sql`
      INSERT INTO trip_members (trip_id, email, user_id, role, person_id, last_opened_at)
      VALUES (${tripId}, ${ownerEmail}, ${ownerUser}, 'owner', ${owner.personId}, ${now})
      ON CONFLICT (trip_id, email) DO NOTHING`
  }
  if (member) {
    const memberUser = await userIdFor(sql, member.email)
    await sql`
      INSERT INTO trip_members (trip_id, email, user_id, role, person_id)
      VALUES (${tripId}, ${normalizeEmail(member.email)}, ${memberUser}, 'member',
        ${member.personId})
      ON CONFLICT (trip_id, email) DO NOTHING`
  }
  const moved = await sql`
    UPDATE expenses SET trip_id = ${tripId} WHERE trip_id IS NULL RETURNING id`
  return { tripId, created, expensesMoved: moved.length }
}
