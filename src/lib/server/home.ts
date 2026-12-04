import type { TripSummary } from './trip-store'

/** Where home sends you: your latest active trip, else all your trips, else a new one. */
export const homeDestination = (trips: readonly Pick<TripSummary, 'id' | 'status'>[]): string => {
  const current = trips.find((t) => t.status === 'active')
  if (current) return `/t/${current.id}`
  return trips.length > 0 ? '/trips' : '/new'
}
