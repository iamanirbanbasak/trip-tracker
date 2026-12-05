import { tripSchema, type Trip } from '../trip/schema'
import { newTripId, normalizeEmail } from './identity'
import { stmt, withLock, type SqlTag } from './sql'

export type Role = 'owner' | 'member'
export type TripStatus = 'active' | 'archived'

/** A trip as one member sees it. */
export interface TripRecord {
  id: string
  status: TripStatus
  trip: Trip
  /** Sent back with edits; a save made against an older value is refused. */
  updatedAt: string
  role: Role
  /** The traveller in `trip.people` this account is, if linked. */
  personId: string | null
}

export interface TripSummary {
  id: string
  name: string
  status: TripStatus
  role: Role
  firstDay: string
  lastDay: string
  updatedAt: string
}

export interface Member {
  email: string
  userId: string | null
  role: Role
  personId: string | null
}

export class StaleTripError extends Error {
  constructor() {
    super('This trip was changed by someone else. Reload to see the latest version.')
    this.name = 'StaleTripError'
  }
}

export class ArchivedTripError extends Error {
  constructor() {
    super('This trip is archived. Unarchive it to make changes.')
    this.name = 'ArchivedTripError'
  }
}

export class LastOwnerError extends Error {
  constructor() {
    super("The trip's owner can't be removed.")
    this.name = 'LastOwnerError'
  }
}

export interface TripStore {
  create(
    owner: { userId: string; email: string },
    trip: Trip,
    personId: string | null,
  ): Promise<TripRecord>
  /**
   * Like `create`, but null when this person already owns `maxOwned` trips. Atomic, so
   * parallel requests can't overshoot.
   */
  createCapped(
    owner: { userId: string; email: string },
    trip: Trip,
    personId: string | null,
    maxOwned: number,
  ): Promise<TripRecord | null>
  getForUser(tripId: string, userId: string): Promise<TripRecord | null>
  listForUser(userId: string): Promise<TripSummary[]>
  updateConfig(tripId: string, trip: Trip, expectedUpdatedAt: string): Promise<string>
  /** Remember that this member just opened the trip (home opens the latest one). */
  markOpened(tripId: string, userId: string): Promise<void>
  setStatus(tripId: string, status: TripStatus): Promise<void>
  remove(tripId: string): Promise<void>
  listMembers(tripId: string): Promise<Member[]>
  addMember(tripId: string, email: string, personId: string | null): Promise<void>
  removeMember(tripId: string, email: string): Promise<void>
  claimInvites(userId: string, email: string, emailVerified: boolean): Promise<number>
}

interface RecordRow {
  id: string
  status: TripStatus
  config: unknown
  updated_at: Date | string
  role: Role
  person_id: string | null
}

const iso = (value: Date | string): string => new Date(value).toISOString()

const toRecord = (row: RecordRow): TripRecord => ({
  id: row.id,
  status: row.status,
  trip: tripSchema.parse(typeof row.config === 'string' ? JSON.parse(row.config) : row.config),
  updatedAt: iso(row.updated_at),
  role: row.role,
  personId: row.person_id,
})

export const createTripStore = (sql: SqlTag): TripStore => ({
  async create(owner, trip, personId) {
    const id = newTripId()
    const now = new Date().toISOString()
    const rows = await sql<RecordRow>`
      WITH t AS (
        INSERT INTO trips (id, owner_id, config, schema_version, created_at, updated_at)
        VALUES (${id}, ${owner.userId}, ${JSON.stringify(trip)}::jsonb, ${trip.schemaVersion},
          ${now}, ${now})
        RETURNING id, status, config, updated_at
      ), m AS (
        INSERT INTO trip_members (trip_id, email, user_id, role, person_id, last_opened_at)
        SELECT id, ${normalizeEmail(owner.email)}, ${owner.userId}, 'owner', ${personId}, ${now}
        FROM t
        RETURNING role, person_id
      )
      SELECT t.id, t.status, t.config, t.updated_at, m.role, m.person_id FROM t, m`
    return toRecord(rows[0])
  },

  async createCapped(owner, trip, personId, maxOwned) {
    const id = newTripId()
    const now = new Date().toISOString()
    const rows = await withLock<RecordRow>(
      sql,
      `trips-owned:${owner.userId}`,
      stmt`
        WITH t AS (
          INSERT INTO trips (id, owner_id, config, schema_version, created_at, updated_at)
          SELECT ${id}::text, ${owner.userId}::text, ${JSON.stringify(trip)}::jsonb,
            ${trip.schemaVersion}::int, ${now}::timestamptz, ${now}::timestamptz
          WHERE (SELECT count(*) FROM trip_members
                 WHERE user_id = ${owner.userId} AND role = 'owner') < ${maxOwned}
          RETURNING id, status, config, updated_at
        ), m AS (
          INSERT INTO trip_members (trip_id, email, user_id, role, person_id, last_opened_at)
          SELECT id, ${normalizeEmail(owner.email)}, ${owner.userId}, 'owner', ${personId},
            ${now}
          FROM t
          RETURNING role, person_id
        )
        SELECT t.id, t.status, t.config, t.updated_at, m.role, m.person_id FROM t, m`,
    )
    return rows.length > 0 ? toRecord(rows[0]) : null
  },

  async getForUser(tripId, userId) {
    const rows = await sql<RecordRow>`
      SELECT t.id, t.status, t.config, date_trunc('milliseconds', t.updated_at) AS updated_at,
        m.role, m.person_id
      FROM trips t JOIN trip_members m ON m.trip_id = t.id
      WHERE t.id = ${tripId} AND m.user_id = ${userId}
      LIMIT 1`
    return rows.length > 0 ? toRecord(rows[0]) : null
  },

  async listForUser(userId) {
    const rows = await sql<{
      id: string
      name: string
      status: TripStatus
      role: Role
      first_day: string
      last_day: string
      updated_at: Date | string
    }>`
      SELECT t.id, t.status, m.role, t.updated_at,
        t.config->>'name' AS name,
        t.config->'days'->0->>'date' AS first_day,
        t.config->'days'->(jsonb_array_length(t.config->'days') - 1)->>'date' AS last_day
      FROM trips t JOIN trip_members m ON m.trip_id = t.id
      WHERE m.user_id = ${userId}
      ORDER BY m.last_opened_at DESC NULLS LAST, t.updated_at DESC, t.id`
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      status: r.status,
      role: r.role,
      firstDay: r.first_day,
      lastDay: r.last_day,
      updatedAt: iso(r.updated_at),
    }))
  },

  async updateConfig(tripId, trip, expectedUpdatedAt) {
    const now = new Date().toISOString()
    const rows = await sql<{ updated_at: Date | string }>`
      UPDATE trips SET config = ${JSON.stringify(trip)}::jsonb, updated_at = ${now}
      WHERE id = ${tripId} AND status = 'active'
        AND date_trunc('milliseconds', updated_at) = ${expectedUpdatedAt}::timestamptz
      RETURNING updated_at`
    if (rows.length > 0) return iso(rows[0].updated_at)
    const current = await sql<{ status: TripStatus }>`SELECT status FROM trips WHERE id = ${tripId}`
    if (current[0]?.status === 'archived') throw new ArchivedTripError()
    throw new StaleTripError()
  },

  async markOpened(tripId, userId) {
    await sql`
      UPDATE trip_members SET last_opened_at = ${new Date().toISOString()}
      WHERE trip_id = ${tripId} AND user_id = ${userId}`
  },

  async setStatus(tripId, status) {
    const now = new Date().toISOString()
    await sql`
      UPDATE trips SET status = ${status}, updated_at = ${now},
        archived_at = ${status === 'archived' ? now : null}
      WHERE id = ${tripId}`
  },

  async remove(tripId) {
    await sql`DELETE FROM trips WHERE id = ${tripId}`
  },

  async listMembers(tripId) {
    const rows = await sql<{
      email: string
      user_id: string | null
      role: Role
      person_id: string | null
    }>`
      SELECT email, user_id, role, person_id FROM trip_members
      WHERE trip_id = ${tripId} ORDER BY role DESC, email`
    return rows.map((r) => ({
      email: r.email,
      userId: r.user_id,
      role: r.role,
      personId: r.person_id,
    }))
  },

  async addMember(tripId, email, personId) {
    await sql`
      INSERT INTO trip_members (trip_id, email, role, person_id)
      VALUES (${tripId}, ${normalizeEmail(email)}, 'member', ${personId})
      ON CONFLICT (trip_id, email) DO UPDATE SET person_id = EXCLUDED.person_id`
  },

  async removeMember(tripId, email) {
    const target = normalizeEmail(email)
    const rows = await sql<{ role: Role }>`
      SELECT role FROM trip_members WHERE trip_id = ${tripId} AND email = ${target}`
    if (rows[0]?.role === 'owner') throw new LastOwnerError()
    await sql`DELETE FROM trip_members WHERE trip_id = ${tripId} AND email = ${target}`
  },

  async claimInvites(userId, email, emailVerified) {
    if (!emailVerified) return 0
    const rows = await sql`
      UPDATE trip_members SET user_id = ${userId}
      WHERE email = ${normalizeEmail(email)} AND user_id IS NULL
      RETURNING trip_id`
    return rows.length
  },
})
