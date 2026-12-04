import { Pool } from '@neondatabase/serverless'
import type { BetterAuthOptions } from 'better-auth'
import { nextCookies } from 'better-auth/next-js'

/** Sessions last 30 days and renew on use, so travellers offline for days stay signed in. */
const THIRTY_DAYS = 60 * 60 * 24 * 30
const ONE_DAY = 60 * 60 * 24

export interface AuthEnv {
  databaseUrl: string
  googleClientId: string
  googleClientSecret: string
}

/** The auth settings, or null until the database and Google credentials are configured. */
export const readAuthEnv = (env: NodeJS.ProcessEnv = process.env): AuthEnv | null => {
  const databaseUrl = env.DATABASE_URL ?? env.POSTGRES_URL
  const googleClientId = env.GOOGLE_CLIENT_ID
  const googleClientSecret = env.GOOGLE_CLIENT_SECRET
  if (!databaseUrl || !googleClientId || !googleClientSecret) return null
  return { databaseUrl, googleClientId, googleClientSecret }
}

/**
 * Better Auth with Google sign-in only. Users, sessions and accounts live in the
 * same Postgres as trips. BETTER_AUTH_SECRET and BETTER_AUTH_URL are read from env.
 */
export const authOptions = (env: AuthEnv): BetterAuthOptions => ({
  database: new Pool({ connectionString: env.databaseUrl }),
  socialProviders: {
    google: { clientId: env.googleClientId, clientSecret: env.googleClientSecret },
  },
  session: { expiresIn: THIRTY_DAYS, updateAge: ONE_DAY },
  plugins: [nextCookies()],
})
