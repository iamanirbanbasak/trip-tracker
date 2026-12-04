import type { Category } from './trip/schema'

/**
 * The categories a new trip starts with. Colour slots are fixed per category,
 * so a colour always means the same kind of spend.
 */
export const CATEGORY_DEFAULTS: readonly Category[] = [
  { id: 'food', label: 'Food', slot: 1 },
  { id: 'transport', label: 'Travel', slot: 2 },
  { id: 'stay', label: 'Stay', slot: 3 },
  { id: 'activities', label: 'Fees & fun', slot: 4 },
  { id: 'shopping', label: 'Shopping', slot: 5 },
  { id: 'data', label: 'SIM & data', slot: 6 },
  { id: 'misc', label: 'Misc', slot: 7 },
]
