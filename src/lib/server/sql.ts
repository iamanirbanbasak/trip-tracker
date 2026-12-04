import { neon } from '@neondatabase/serverless'

/**
 * The one way the app talks to Postgres: a tagged template that returns rows.
 * Neon's HTTP driver in production; an in-process PGlite adapter in tests.
 */
export type SqlTag = <T = Record<string, unknown>>(
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<T[]>

export const neonSql = (url: string): SqlTag => {
  const sql = neon(url)
  return async <T>(strings: TemplateStringsArray, ...values: unknown[]) =>
    (await sql(strings, ...values)) as T[]
}

/** Run a whole SQL statement held in a string (e.g. read from a migration file). */
export const rawQuery = (sql: SqlTag, text: string): Promise<unknown[]> =>
  sql(Object.assign([text], { raw: [text] }) as unknown as TemplateStringsArray)
