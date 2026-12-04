import 'server-only'

import { betterAuth } from 'better-auth'

import { authOptions, readAuthEnv } from './auth-options'

type Auth = ReturnType<typeof betterAuth>

let instance: Auth | null = null

/** Better Auth, created on first use; null until the database and Google credentials exist. */
export const getAuth = (): Auth | null => {
  if (instance) return instance
  const env = readAuthEnv()
  if (!env) return null
  instance = betterAuth(authOptions(env))
  return instance
}
