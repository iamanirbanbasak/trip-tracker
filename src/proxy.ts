import { getSessionCookie } from 'better-auth/cookies'
import { NextResponse, type NextRequest } from 'next/server'

/**
 * Paths anyone may open: sign-in, the privacy policy (Google's consent screen links to it), the
 * API (it answers 401 itself), and app assets.
 */
const PUBLIC =
  /^\/(login|privacy|api|_next|icon|apple-icon|manifest\.webmanifest|sw\.js|favicon\.ico)(\/|$)/

/**
 * An optimistic check only: a missing session cookie goes to sign-in. Real
 * authorisation happens in every page and route handler.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (PUBLIC.test(pathname)) return NextResponse.next()
  if (process.env.DEV_AUTH_EMAIL && process.env.NODE_ENV !== 'production') {
    return NextResponse.next()
  }
  if (getSessionCookie(request)) return NextResponse.next()
  const login = new URL('/login', request.url)
  if (pathname !== '/') login.searchParams.set('next', pathname)
  return NextResponse.redirect(login)
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|.*\\.png$).*)'],
}
