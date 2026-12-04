import 'server-only'

import type { RouteDeps } from './access'
import { getSessionUser } from './session'
import { createSqlExpenseStore, getSql } from './store'
import { makeTripRoutes } from './trip-routes'
import { createTripStore } from './trip-store'

/** Production wiring: connects to the database on the first request, not at import. */
const productionDeps = (): RouteDeps => {
  const sql = getSql()
  return {
    getUser: getSessionUser,
    trips: createTripStore(sql),
    expenses: createSqlExpenseStore(sql),
  }
}

export const routes = makeTripRoutes(productionDeps)
