'use client'

import { createContext, useContext, type ReactNode } from 'react'

import type { Trip } from '@/lib/trip/schema'

export class MissingTripError extends Error {
  constructor() {
    super('useTrip() was called outside a <TripProvider>')
    this.name = 'MissingTripError'
  }
}

/** Who the signed-in person is on this trip. */
export interface TripMeta {
  tripId: string
  role: 'owner' | 'member'
  /** The traveller this account is, if linked; expenses are logged as them. */
  personId: string | null
  status: 'active' | 'archived'
}

const TripContext = createContext<{ trip: Trip; meta: TripMeta } | null>(null)

/** Makes one trip, and your place on it, available to every component below it. */
export function TripProvider({
  trip,
  meta,
  children,
}: {
  trip: Trip
  meta: TripMeta
  children: ReactNode
}) {
  return <TripContext.Provider value={{ trip, meta }}>{children}</TripContext.Provider>
}

const useTripContext = () => {
  const value = useContext(TripContext)
  if (!value) throw new MissingTripError()
  return value
}

export const useTrip = (): Trip => useTripContext().trip

export const useTripMeta = (): TripMeta => useTripContext().meta
