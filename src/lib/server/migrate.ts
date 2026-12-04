import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

import { rawQuery, type SqlTag } from './sql'

export const MIGRATIONS_DIR = path.join(process.cwd(), 'migrations')

/** Split a migration file into statements (our migrations hold no functions or quoted `;`). */
const statements = (text: string): string[] =>
  text
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
    .filter((s) => s.length > 0)

/**
 * Apply every `*.sql` file in `dir` that hasn't run yet, in name order. Stops at
 * the first failure without recording it, so fixing the cause and rerunning works.
 */
export const runAppMigrations = async (sql: SqlTag, dir = MIGRATIONS_DIR): Promise<string[]> => {
  await sql`
    CREATE TABLE IF NOT EXISTS app_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`
  const rows = await sql<{ name: string }>`SELECT name FROM app_migrations`
  const done = new Set(rows.map((r) => r.name))
  const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()
  const applied: string[] = []
  for (const file of files) {
    if (done.has(file)) continue
    const text = await readFile(path.join(dir, file), 'utf8')
    try {
      for (const statement of statements(text)) await rawQuery(sql, statement)
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error)
      const hint = file.includes('expense_trip_required')
        ? ' Expenses without a trip remain: run scripts/migrate-legacy-trip.ts first.'
        : ''
      throw new Error(`Migration ${file} failed: ${reason}.${hint}`, { cause: error })
    }
    await sql`INSERT INTO app_migrations (name) VALUES (${file})`
    applied.push(file)
  }
  return applied
}
