import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(import.meta.dirname, '../..')

/**
 * SHA-256 fingerprints of words that must never be committed: the original
 * travellers' names and email, a booking reference, a hotel phone number, the
 * private deployment address, flight numbers. Fingerprints, so this file
 * doesn't publish them itself. LICENSE is exempt (it names the copyright holder).
 */
const FORBIDDEN = new Set([
  '95ce8dd7181b4f1919531449dd3054e78aa0d976ef67d51bb0dd4d80081a0ea0',
  '25e5962f4841dcba67697f669d3c7ca4bc9aceafdda73a408a465dbb833f14df',
  '8d142286c7ff7bc246aa4b9a4c21467f1cb0d7efcdde00eff40fc4b7c9fb7e9a',
  '26991a1476c5d96b01da5097180f37fd4ced92e5d8b9f42dfd9c9de54cb4f740',
  'fe20b6b61fc24d5416852726a27c5c821e969009cfbf6b322b3e18a4433322d7',
  'e3fe6e75c7f0fb412415a45d7ee517c9ca15b88118b405f4a46f6e7cd253af3d',
  'cb74d408741344e99157b76b950c3341908a30bef3c5fff2127ac36530d03b0a',
  '6bba87af44539c35f13e4ac3899a06e093fd8f111a48726cacf808da6dc3af40',
  '6282cd2857940bdb6d133b9ed20b5f1bf5cb040aed0a4ea36d95e6112b206fd7',
  'ce4cc76021b18a3b8b56f68b713b9c69cb6f8a938ed2faea3b69906376a42f59',
])

const EXEMPT = new Set(['LICENSE', 'package-lock.json'])

const fingerprint = (word: string) => createHash('sha256').update(word).digest('hex')

/** Lower-case words, keeping hyphens (`a-b-c`) and joining "AB 123"-style codes. */
const words = (text: string): string[] => {
  const lower = text.toLowerCase()
  const plain = lower.split(/[^a-z0-9-]+/).filter(Boolean)
  const joined = [...lower.matchAll(/\b([a-z]{2}) ?(\d{2,4})\b/g)].map((m) => `${m[1]}${m[2]}`)
  return [...plain, ...joined]
}

describe('personal data', () => {
  it('appears in no tracked file', () => {
    const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && !EXEMPT.has(f) && !/\.(png|ico|jpg|woff2?)$/.test(f))
    const offenders = files.filter((file) => {
      const text = readFileSync(path.join(ROOT, file), 'utf8')
      return words(text).some((w) => FORBIDDEN.has(fingerprint(w)))
    })
    expect(offenders).toEqual([])
  })
})
