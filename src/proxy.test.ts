import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { proxy } from './proxy'

const visit = (path: string, cookie?: string) =>
  proxy(
    new NextRequest(`http://localhost${path}`, {
      headers: cookie ? { cookie } : {},
    }),
  )

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('proxy', () => {
  it('sends signed-out visitors to the sign-in page', () => {
    vi.stubEnv('DEV_AUTH_EMAIL', '')
    const res = visit('/t/abc')
    expect(res.status).toBe(307)
    expect(new URL(res.headers.get('location') ?? '').pathname).toBe('/login')
  })

  it('lets a visitor with a session cookie through', () => {
    vi.stubEnv('DEV_AUTH_EMAIL', '')
    const res = visit('/t/abc', 'better-auth.session_token=abc.def')
    expect(res.headers.get('location')).toBeNull()
  })

  it('never blocks the sign-in page or the API', () => {
    vi.stubEnv('DEV_AUTH_EMAIL', '')
    expect(visit('/login').headers.get('location')).toBeNull()
    expect(visit('/api/trips').headers.get('location')).toBeNull()
  })

  it('lets anyone read the privacy policy', () => {
    vi.stubEnv('DEV_AUTH_EMAIL', '')
    expect(visit('/privacy').headers.get('location')).toBeNull()
  })
})
