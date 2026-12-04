import { PGlite } from '@electric-sql/pglite'

import { runAppMigrations } from '../src/lib/server/migrate'
import type { SqlTag } from '../src/lib/server/sql'

/** A fresh in-memory Postgres per test, behind the same tagged template the app uses. */
export const makeTestSql = async ({ migrate = true }: { migrate?: boolean } = {}): Promise<{
  sql: SqlTag
  close: () => Promise<void>
}> => {
  const db = new PGlite()
  const sql: SqlTag = async <T>(strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.reduce((acc, part, i) => `${acc}$${i}${part}`)
    const result = await db.query<T>(text, values)
    return result.rows
  }
  // The columns of Better Auth's user table that the app reads.
  await sql`
    CREATE TABLE "user" (id text PRIMARY KEY, email text NOT NULL,
      "emailVerified" boolean NOT NULL, name text NOT NULL)`
  if (migrate) await runAppMigrations(sql)
  return { sql, close: () => db.close() }
}
