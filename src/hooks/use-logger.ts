'use client'

import { useCallback, useSyncExternalStore } from 'react'

import { useTrip, useTripMeta } from '@/components/trip/trip-context'
import { localKeys } from '@/lib/local-data'

const listeners = new Set<() => void>()

/**
 * Whether someone has picked their name since the app was last opened or
 * brought back to the foreground. Kept in memory only, so every fresh open
 * starts unconfirmed.
 */
let confirmed = false

const notify = () => listeners.forEach((listener) => listener())

const readStored = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key)
  } catch (error: unknown) {
    console.warn('Could not read who last logged on this phone', error)
    return null
  }
}

// Ask again as soon as the app leaves the screen, so the picker is already
// showing when you come back (no flash of the app underneath).
const onVisibilityChange = () => {
  if (document.visibilityState === 'hidden' && confirmed) {
    confirmed = false
    notify()
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  if (listeners.size === 1) {
    window.addEventListener('storage', notify)
    document.addEventListener('visibilitychange', onVisibilityChange)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      window.removeEventListener('storage', notify)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }
}

/**
 * Who is logging on this phone.
 * - An account linked to a traveller always logs as them; no picker.
 * - Otherwise `logger` is the person confirmed for this visit, or null while the
 *   picker should show, and `lastPicked` is whoever picked last on this phone.
 * `ready` is false during server render, before the phone's storage can be read.
 */
export const useLogger = (userId: string) => {
  const { people } = useTrip()
  const { tripId, personId } = useTripMeta()
  const key = localKeys(userId, tripId).logger
  // A primitive snapshot (`"1:asha"`) so React can compare it cheaply.
  const getSnapshot = useCallback(() => `${confirmed ? 1 : 0}:${readStored(key) ?? ''}`, [key])
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => '')

  const setLogger = useCallback(
    (person: string) => {
      try {
        window.localStorage.setItem(key, person)
      } catch (error: unknown) {
        console.warn('Could not remember who is logging on this phone', error)
      }
      confirmed = true
      notify()
    },
    [key],
  )

  const linked = personId && people.some((p) => p.id === personId) ? personId : null
  if (snapshot === '') return { ready: false, logger: null, lastPicked: null, linked, setLogger }
  if (linked) return { ready: true, logger: linked, lastPicked: linked, linked, setLogger }
  const split = snapshot.indexOf(':')
  const flag = snapshot.slice(0, split)
  const last = snapshot.slice(split + 1)
  const lastPicked = people.some((p) => p.id === last) ? last : null
  return { ready: true, logger: flag === '1' ? lastPicked : null, lastPicked, linked, setLogger }
}
