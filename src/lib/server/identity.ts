const GMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com'])

/**
 * The form an email is stored and matched in. Google ignores dots and `+tags`
 * in Gmail addresses, so `J.Doe+trip@googlemail.com` and `jdoe@gmail.com` are
 * one inbox; other providers may not, so their addresses are only trimmed and
 * lower-cased.
 */
export const normalizeEmail = (email: string): string => {
  const lower = email.trim().toLowerCase()
  const at = lower.lastIndexOf('@')
  if (at < 0) return lower
  const domain = lower.slice(at + 1)
  if (!GMAIL_DOMAINS.has(domain)) return lower
  const local = lower.slice(0, at).split('+')[0].replaceAll('.', '')
  return `${local}@gmail.com`
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'
const ID_LENGTH = 21

/** A random, unguessable, URL-safe trip id (64 symbols: each byte maps evenly). */
export const newTripId = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH))
  return Array.from(bytes, (b) => ALPHABET[b & 63]).join('')
}
