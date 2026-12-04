import type { NearbySearch } from '../nearby'
import {
  EMERGENCY_FALLBACK_NOTE,
  emergencyNumbersFor,
  type EmergencyNumber,
} from '../world/emergency'

/** The Nearby tab's buttons and tips for one country (or the generic fallback). */
export interface NearbyPack {
  /** One big shortcut above the rest, e.g. the nearest 7-Eleven in Thailand. */
  highlight?: NearbySearch
  food: readonly NearbySearch[]
  essentials: readonly NearbySearch[]
  extras: readonly NearbySearch[]
  emergencyNumbers: readonly EmergencyNumber[]
  /** Shown instead of numbers when the app has no checked list for the country. */
  emergencyNote?: string
}

/* ---------- Thailand ---------- */

const SEVEN_ELEVEN: NearbySearch = {
  id: 'seven-eleven',
  label: 'Nearest 7-Eleven',
  query: '7-Eleven',
  icon: 'store',
  tip: 'Water, snacks, hot toasties and SIM top-ups. Most are open 24 hours.',
}

const TH_FOOD: readonly NearbySearch[] = [
  { id: 'thai', label: 'Thai food', query: 'Thai restaurant', icon: 'utensils' },
  { id: 'street', label: 'Street food', query: 'street food', icon: 'soup' },
  { id: 'seafood', label: 'Seafood', query: 'seafood restaurant', icon: 'fish' },
  { id: 'cafe', label: 'Cafés', query: 'cafe', icon: 'coffee' },
]

const TH_ESSENTIALS: readonly NearbySearch[] = [
  {
    id: 'atm',
    label: 'ATM',
    query: 'ATM',
    icon: 'banknote',
    tip: 'Thai ATMs charge about ฿220 per withdrawal on a foreign card. Take out more, less often.',
  },
  {
    id: 'exchange',
    label: 'Money exchange',
    query: 'currency exchange',
    icon: 'exchange',
    tip: 'Booths in town usually beat airport and hotel rates. Bring clean, untorn dollar notes.',
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy',
    query: 'pharmacy',
    icon: 'pharmacy',
    tip: 'Pharmacists sell most everyday medicines over the counter. Look for ร้านขายยา.',
  },
  {
    id: 'toilet',
    label: 'Toilet',
    query: 'public toilet',
    icon: 'toilet',
    tip: '7-Elevens rarely have one. Malls, cafés and petrol stations usually do.',
  },
  {
    id: 'hospital',
    label: 'Hospital',
    query: 'hospital',
    icon: 'hospital',
    tip: 'Private hospitals have English-speaking staff. Keep your insurance details handy.',
  },
  {
    id: 'police',
    label: 'Tourist Police',
    query: 'tourist police',
    icon: 'police',
    tip: 'They speak English and handle scams and lost items. Or call 1155.',
  },
]

const TH_EXTRAS: readonly NearbySearch[] = [
  {
    id: 'massage',
    label: 'Thai massage',
    query: 'Thai massage',
    icon: 'massage',
    tip: 'Check the price board before you sit down.',
  },
  { id: 'sights', label: 'Things to see', query: 'tourist attractions', icon: 'camera' },
]

export const THAILAND_PACK: NearbyPack = {
  highlight: SEVEN_ELEVEN,
  food: TH_FOOD,
  essentials: TH_ESSENTIALS,
  extras: TH_EXTRAS,
  emergencyNumbers: emergencyNumbersFor('TH') ?? [],
}

/* ---------- Anywhere else ---------- */

export const GENERIC_PACK: NearbyPack = {
  food: [
    { id: 'restaurants', label: 'Restaurants', query: 'restaurant', icon: 'utensils' },
    { id: 'street', label: 'Street food', query: 'street food', icon: 'soup' },
    { id: 'cafe', label: 'Cafés', query: 'cafe', icon: 'coffee' },
  ],
  essentials: [
    { id: 'atm', label: 'ATM', query: 'ATM', icon: 'banknote' },
    { id: 'exchange', label: 'Money exchange', query: 'currency exchange', icon: 'exchange' },
    { id: 'pharmacy', label: 'Pharmacy', query: 'pharmacy', icon: 'pharmacy' },
    { id: 'toilet', label: 'Toilet', query: 'public toilet', icon: 'toilet' },
    { id: 'hospital', label: 'Hospital', query: 'hospital', icon: 'hospital' },
    { id: 'police', label: 'Police', query: 'police station', icon: 'police' },
  ],
  extras: [{ id: 'sights', label: 'Things to see', query: 'tourist attractions', icon: 'camera' }],
  emergencyNumbers: [],
  emergencyNote: EMERGENCY_FALLBACK_NOTE,
}

const PACKS: Record<string, NearbyPack> = { TH: THAILAND_PACK }

/**
 * The Nearby pack for the country you're in: its own tips where the app has
 * them, the generic searches elsewhere, and checked emergency numbers or the
 * safe fallback note.
 */
export const nearbyPackFor = (countryCode: string | undefined): NearbyPack => {
  const code = countryCode?.toUpperCase()
  const pack = (code && PACKS[code]) || GENERIC_PACK
  const numbers = emergencyNumbersFor(code)
  return numbers
    ? { ...pack, emergencyNumbers: numbers, emergencyNote: undefined }
    : { ...pack, emergencyNumbers: [], emergencyNote: EMERGENCY_FALLBACK_NOTE }
}
