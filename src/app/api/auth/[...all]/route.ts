import { toNextJsHandler } from 'better-auth/next-js'
import { NextResponse } from 'next/server'

import { getAuth } from '@/lib/server/auth'

const notConfigured = () =>
  NextResponse.json(
    { error: 'Sign-in is not set up yet: add the database and Google credentials.' },
    { status: 503 },
  )

const handle = (method: 'GET' | 'POST') => (request: Request) => {
  const auth = getAuth()
  if (!auth) return notConfigured()
  return toNextJsHandler(auth)[method](request)
}

export const GET = handle('GET')
export const POST = handle('POST')
