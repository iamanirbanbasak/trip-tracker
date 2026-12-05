import { neon } from '@neondatabase/serverless'

/** One statement, built but not yet run, so several can run in one transaction. */
export interface Statement {
  strings: TemplateStringsArray
  values: unknown[]
}

export const stmt = (strings: TemplateStringsArray, ...values: unknown[]): Statement => ({
  strings,
  values,
})

/**
 * The one way the app talks to Postgres: a tagged template that returns rows.
 * Neon's HTTP driver in production; an in-process PGlite adapter in tests.
 */
export interface SqlTag {
  <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]>
  /** Run statements in order in one transaction; resolves to each statement's rows. */
  transaction(statements: Statement[]): Promise<unknown[][]>
}

export const neonSql = (url: string): SqlTag => {
  const sql = neon(url)
  const tag = async <T>(strings: TemplateStringsArray, ...values: unknown[]) =>
    (await sql(strings, ...values)) as T[]
  const transaction = async (statements: Statement[]) =>
    (await sql.transaction(statements.map((s) => sql(s.strings, ...s.values)))) as unknown[][]
  return Object.assign(tag, { transaction })
}

/**
 * Run `statement` while holding the lock named `key` until its transaction ends. Parallel
 * requests for the same key then go one at a time, and each sees what the last one saved,
 * so a "count, then insert if under the limit" statement can't be raced past its limit.
 */
export const withLock = async <T>(sql: SqlTag, key: string, statement: Statement) => {
  const [, rows] = await sql.transaction([
    stmt`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${key}))`,
    statement,
  ])
  return rows as T[]
}

/** Run a whole SQL statement held in a string (e.g. read from a migration file). */
export const rawQuery = (sql: SqlTag, text: string): Promise<unknown[]> =>
  sql(Object.assign([text], { raw: [text] }) as unknown as TemplateStringsArray)
