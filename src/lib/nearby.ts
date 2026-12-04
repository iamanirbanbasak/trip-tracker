/**
 * The Nearby tab: one-tap Google Maps searches around where you are, with a
 * local tip for each. Google Maps brings ratings, photos and "open now"; this
 * app only adds the shortcuts and the advice.
 */

export interface LatLng {
  lat: number
  lon: number
}

export type SearchIcon =
  | 'store'
  | 'utensils'
  | 'soup'
  | 'fish'
  | 'coffee'
  | 'banknote'
  | 'exchange'
  | 'pharmacy'
  | 'toilet'
  | 'hospital'
  | 'police'
  | 'massage'
  | 'camera'

export interface NearbySearch {
  id: string
  label: string
  /** What Google Maps is asked to find. */
  query: string
  icon: SearchIcon
  tip?: string
}

/** Street level: close enough that results start with what's walkable. */
const ZOOM = 16

const fixed = (n: number) => n.toFixed(5)

/**
 * A Google Maps search link. With your position it centres on you; without
 * one, Google Maps falls back to the phone's own location. Either way it
 * opens the Google Maps app when it's installed.
 */
export const mapsSearchUrl = (query: string, here: LatLng | null): string => {
  const q = encodeURIComponent(query)
  if (!here) return `https://www.google.com/maps/search/?api=1&query=${q}`
  return `https://www.google.com/maps/search/${q}/@${fixed(here.lat)},${fixed(here.lon)},${ZOOM}z`
}

/** Walking directions to an address, from wherever you are. */
export const walkingDirectionsUrl = (address: string): string =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}&travelmode=walking`
