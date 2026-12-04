/**
 * Creates or updates every table the app needs: Better Auth's (user, session,
 * account, verification), then the app's own SQL migrations in migrations/.
 *
 * Run: DATABASE_URL=... GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run db:migrate
 * Before touching production, take a Neon backup branch (see the design doc, section 5.8).
 */
import { getMigrations } from 'better-auth/db/migration'

import { authOptions, readAuthEnv } from '../src/lib/server/auth-options'
import { runAppMigrations } from '../src/lib/server/migrate'
import { neonSql } from '../src/lib/server/sql'

const main = async (): Promise<void> => {
  const env = readAuthEnv()
  if (!env) {
    throw new Error('Set DATABASE_URL, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first.')
  }
  const auth = await getMigrations(authOptions(env))
  await auth.runMigrations()
  console.log(`Auth tables: ${auth.toBeCreated.length} created, ${auth.toBeAdded.length} updated`)
  const applied = await runAppMigrations(neonSql(env.databaseUrl))
  console.log(applied.length > 0 ? `Applied ${applied.join(', ')}` : 'App tables up to date')
}

main().catch((error: unknown) => {
  console.error('Migration failed', error)
  process.exitCode = 1
})
