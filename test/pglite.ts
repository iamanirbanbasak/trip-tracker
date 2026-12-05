import { PGlite } from '@electric-sql/pglite'

import { runAppMigrations } from '../src/lib/server/migrate'
import type { SqlTag, Statement } from '../src/lib/server/sql'

/** A fresh in-memory Postgres per test, behind the same tagged template the app uses. */
export const makeTestSql = async ({ migrate = true }: { migrate?: boolean } = {}): Promise<{
  sql: SqlTag
  close: () => Promise<void>
}> => {
  const db = new PGlite()
  const toText = (strings: TemplateStringsArray) =>
    strings.reduce((acc, part, i) => `${acc}$${i}${part}`)
  const tag = async <T>(strings: TemplateStringsArray, ...values: unknown[]) =>
    (await db.query<T>(toText(strings), values)).rows
  const transaction = (statements: Statement[]) =>
    db.transaction(async (tx) => {
      const results: unknown[][] = []
      for (const s of statements) results.push((await tx.query(toText(s.strings), s.values)).rows)
      return results
    })
  const sql: SqlTag = Object.assign(tag, { transaction })
  // The columns of Better Auth's user table that the app reads.
  await sql`
    CREATE TABLE "user" (id text PRIMARY KEY, email text NOT NULL,
      "emailVerified" boolean NOT NULL, name text NOT NULL)`
  if (migrate) await runAppMigrations(sql)
  return { sql, close: () => db.close() }
}
