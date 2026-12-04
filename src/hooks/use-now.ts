'use client'

import { useSyncExternalStore } from 'react'

const MINUTE_MS = 60_000

let snapshot = 0
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | null = null

const tick = () => {
  snapshot = Date.now()
  listeners.forEach((l) => l())
}

/** Fire just after each minute boundary so clocks flip with the phone's own. */
const schedule = () => {
  timer = setTimeout(
    () => {
      tick()
      schedule()
    },
    MINUTE_MS - (Date.now() % MINUTE_MS) + 50,
  )
}

// Phones pause timers in the background; catch up as soon as the app is visible.
const onVisible = () => {
  if (document.visibilityState === 'visible') tick()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  if (!timer) {
    schedule()
    document.addEventListener('visibilitychange', onVisible)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer) {
      clearTimeout(timer)
      timer = null
      document.removeEventListener('visibilitychange', onVisible)
    }
  }
}

const getSnapshot = () => {
  if (snapshot === 0) snapshot = Date.now()
  return snapshot
}

/** Current time, refreshed on every minute boundary; null during server render. */
export const useNow = (): Date | null => {
  const ms = useSyncExternalStore(subscribe, getSnapshot, () => 0)
  return ms === 0 ? null : new Date(ms)
}
