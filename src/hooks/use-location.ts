'use client'

import { useCallback, useEffect, useState } from 'react'

import type { LatLng } from '@/lib/nearby'

export type LocationState =
  | { status: 'locating' }
  | { status: 'found'; position: LatLng; accuracy: number }
  | { status: 'denied' }
  | { status: 'unavailable' }

const locate = () =>
  new Promise<GeolocationPosition>((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('This browser has no location service'))
      return
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15_000,
      maximumAge: 30_000,
    })
  })

const isDenied = (error: unknown): boolean =>
  typeof GeolocationPositionError !== 'undefined' &&
  error instanceof GeolocationPositionError &&
  error.code === error.PERMISSION_DENIED

/**
 * The phone's position, asked for only when the Nearby tab opens. Searches
 * still work without it: Google Maps then uses its own idea of where you are.
 */
export const useLocation = () => {
  const [state, setState] = useState<LocationState>({ status: 'locating' })

  const onFix = useCallback((fix: GeolocationPosition) => {
    setState({
      status: 'found',
      position: { lat: fix.coords.latitude, lon: fix.coords.longitude },
      accuracy: fix.coords.accuracy,
    })
  }, [])

  const onError = useCallback((error: unknown) => {
    console.warn('Nearby: no location', error)
    setState({ status: isDenied(error) ? 'denied' : 'unavailable' })
  }, [])

  useEffect(() => {
    locate().then(onFix, onError)
  }, [onFix, onError])

  const refresh = () => {
    setState({ status: 'locating' })
    locate().then(onFix, onError)
  }

  return { ...state, refresh }
}
