/*
 * Lets the home-screen app open with no signal (ferry, minivan, airplane mode).
 *
 * - Trip pages (/t/<id>): network first, falling back to that trip's last copy
 *   (or, for /, the last trip opened) if the network is down or too slow.
 *   Signing out deletes these copies.
 * - /_next/static: cache first. File names are content-hashed, so a cached
 *   file is never stale.
 * - Icons and the manifest: cached copy now, fresh copy in the background.
 * - /api: never cached. Expenses have their own offline queue in the app.
 */

const VERSION = 'v2'
const PAGES = `trip-pages-${VERSION}`
const ASSETS = `trip-assets-${VERSION}`
const NAVIGATION_TIMEOUT_MS = 4000

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('trip-') && key !== PAGES && key !== ASSETS)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

const isCacheableAsset = (url) =>
  url.origin === self.location.origin &&
  !url.pathname.startsWith('/api/') &&
  !url.pathname.startsWith('/_vercel/') &&
  url.pathname !== '/sw.js'

// The page loads its scripts before this worker controls it; it posts their
// URLs here so the very first visit is enough to work offline.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'cache-urls' || !Array.isArray(event.data.urls)) return
  const urls = event.data.urls.filter((u) => {
    try {
      return isCacheableAsset(new URL(u))
    } catch {
      return false
    }
  })
  event.waitUntil(
    caches.open(ASSETS).then((cache) =>
      Promise.all(
        urls.map((u) =>
          cache.match(u).then((hit) =>
            hit
              ? undefined
              : cache.add(u).catch((error) => console.warn('[sw] could not cache', u, error)),
          ),
        ),
      ),
    ),
  )
})

const timeout = (ms) =>
  new Promise((_, reject) => setTimeout(() => reject(new Error('navigation timeout')), ms))

/** Saved under the trip's own path, plus `/__last` so opening / offline finds your last trip. */
const LAST_TRIP = '/__last'
const isTripPage = (pathname) => pathname.startsWith('/t/')

const handleNavigation = async (request) => {
  const cache = await caches.open(PAGES)
  const asked = new URL(request.url).pathname
  const network = fetch(request).then((response) => {
    const landed = new URL(response.url || request.url).pathname
    if (response.ok && isTripPage(landed)) {
      cache.put(landed, response.clone())
      cache.put(LAST_TRIP, response.clone())
    }
    return response
  })
  // If the saved copy wins the race, a later network failure is expected, not an error.
  network.catch(() => undefined)
  try {
    return await Promise.race([network, timeout(NAVIGATION_TIMEOUT_MS)])
  } catch (error) {
    const fallback = asked === '/' ? await cache.match(LAST_TRIP) : undefined
    const cached = (await cache.match(asked)) ?? fallback
    if (cached) return cached
    // Nothing saved yet: wait for the network after all.
    console.warn('[sw] no saved page; waiting for the network', error)
    return network
  }
}

const cacheFirst = async (request) => {
  const cache = await caches.open(ASSETS)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) cache.put(request, response.clone())
  return response
}

const staleWhileRevalidate = async (request) => {
  const cache = await caches.open(ASSETS)
  const cached = await cache.match(request)
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone())
      return response
    })
    .catch((error) => {
      if (!cached) throw error
      return cached
    })
  return cached ?? network
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (!isCacheableAsset(url)) return

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request))
    return
  }
  // App Router data requests vary by header, not URL; leave them to the network.
  if (request.headers.get('RSC') || url.searchParams.has('_rsc')) return
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(request))
    return
  }
  event.respondWith(staleWhileRevalidate(request))
})
