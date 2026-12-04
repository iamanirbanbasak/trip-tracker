'use client'

import { useEffect } from 'react'

/** Hand the worker every script, style and font this page already loaded. */
const cacheLoadedAssets = (worker: ServiceWorker) => {
  const { origin } = window.location
  const loaded = performance
    .getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((url) => url.startsWith(origin))
  // Not '/': it only redirects to a trip, and trip pages are saved per trip by the worker.
  worker.postMessage({ type: 'cache-urls', urls: loaded })
}

/**
 * Registers the offline worker in production. In development it would serve
 * stale code between edits, so any worker left over from a build is removed.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return

    if (process.env.NODE_ENV !== 'production') {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
        .catch((error: unknown) => console.warn('Could not remove the dev service worker', error))
      return
    }

    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        if (registration.active) cacheLoadedAssets(registration.active)
      })
      .catch((error: unknown) => console.error('Offline support failed to start', error))
  }, [])

  return null
}
