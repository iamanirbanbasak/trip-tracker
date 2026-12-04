import thailandJson from '../examples/sample-thailand.json'
import threeZoneJson from '../examples/sample-three-zones.json'
import { tripSchema, type Trip } from '../src/lib/trip/schema'

/** A fictional two-person, 11-day trip with flights across zones, three stays and cash pots. */
export const thailandTrip: Trip = tripSchema.parse(thailandJson)

/** A structurally different trip: 3 zones, 1 traveller, GBP at home, a DST change. */
export const threeZoneTrip: Trip = tripSchema.parse(threeZoneJson)
