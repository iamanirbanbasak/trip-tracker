'use client'

import { createAuthClient } from 'better-auth/react'

/** Talks to /api/auth on this same site. */
export const authClient = createAuthClient()
