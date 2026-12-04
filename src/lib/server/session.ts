import 'server-only'

import { headers } from 'next/headers'
import { connection } from 'next/server'

import { getAuth } from './auth'
import { getSql } from './store'
import { createTripStore, type TripStore } from './trip-store'

export interface SessionUser {
  id: string
  email: string
  emailVerified: boolean
  name: string
}

/**
 * A fixed local user while credentials don't exist yet: set DEV_AUTH_EMAIL in
 * .env.local. Never active in production builds.
 */
const devUser = (): SessionUser | null => {
  const email = process.env.DEV_AUTH_EMAIL
  if (!email || process.env.NODE_ENV === 'production') return null
  return { id: `dev:${email}`, email, emailVerified: true, name: email.split('@')[0] }
}

/**
 * Join any trips this person was invited to since their last request. Cheap
 * (one indexed UPDATE that usually matches nothing), so an invite works even
 * for someone already signed in. The local development user never claims real
 * invites: a claim can't be undone and would lock the real account out.
 */
export const resolveSessionUser = async (
  user: SessionUser,
  trips: TripStore,
  { dev = false }: { dev?: boolean } = {},
): Promise<SessionUser> => {
  if (!dev) await trips.claimInvites(user.id, user.email, user.emailVerified)
  return user
}

/** The signed-in user for this request, or null. Joining invited trips happens here. */
export const getSessionUser = async (): Promise<SessionUser | null> => {
  // Always decided per request, never baked into a prerendered page at build time.
  await connection()
  const dev = devUser()
  if (dev) return resolveSessionUser(dev, createTripStore(getSql()), { dev: true })
  const auth = getAuth()
  if (!auth) return null
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  const user: SessionUser = {
    id: session.user.id,
    email: session.user.email,
    emailVerified: session.user.emailVerified,
    name: session.user.name,
  }
  return resolveSessionUser(user, createTripStore(getSql()))
}
