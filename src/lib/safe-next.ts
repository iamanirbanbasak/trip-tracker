const BASE = 'http://same-site.invalid'

/**
 * Where to send someone after sign-in: only a path on this site. The value is
 * parsed the way a browser would (so `/\evil.com` and tabs can't sneak out),
 * and anything that resolves to another origin falls back to home.
 */
export const safeNext = (value: string | string[] | undefined): string => {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/'
  if (/[\\\u0000-\u001f]/.test(value) || value.startsWith('//')) return '/'
  try {
    const url = new URL(value, BASE)
    if (url.origin !== BASE) return '/'
    const out = `${url.pathname}${url.search}${url.hash}`
    // Dot segments can normalise into `//host`; check what will actually be sent.
    return out.startsWith('//') || out.startsWith('/\\') ? '/' : out
  } catch (error: unknown) {
    // An unparseable value is an expected rejection, not a failure.
    if (error instanceof TypeError) return '/'
    throw error
  }
}
