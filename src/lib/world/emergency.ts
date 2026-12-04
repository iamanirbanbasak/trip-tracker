/**
 * Emergency phone numbers by country (ISO 3166 alpha-2). A wrong number here is
 * dangerous, so a country is listed only when its numbers are confirmed: the
 * EU's single number 112 (required by EU law in every member state, and also
 * used in Iceland, Norway, Switzerland and Liechtenstein), and numbers checked
 * against Wikipedia's "List of emergency telephone numbers" (Dec 2026). Any
 * other country gets the app's safe fallback note instead of a guess.
 *
 * To add a country, cite the official source in the pull request.
 */

export interface EmergencyNumber {
  label: string
  number: string
}

const one = (number: string): EmergencyNumber[] => [{ label: 'Emergency', number }]

const EU_112 =
  'AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IT LT LU LV MT NL PL PT RO SE SI SK IS NO CH LI'

const NUMBERS: Record<string, EmergencyNumber[]> = {
  ...Object.fromEntries(EU_112.split(' ').map((code) => [code, one('112')])),
  GB: [
    { label: 'Emergency', number: '999' },
    { label: 'Also works', number: '112' },
  ],
  US: one('911'),
  CA: one('911'),
  MX: one('911'),
  PH: one('911'),
  JO: one('911'),
  AU: one('000'),
  NZ: one('111'),
  HK: one('999'),
  MY: one('999'),
  QA: one('999'),
  BD: one('999'),
  OM: one('9999'),
  IN: one('112'),
  TR: one('112'),
  CO: one('123'),
  KE: [
    { label: 'Emergency', number: '999' },
    { label: 'Also works', number: '112' },
  ],
  SG: [
    { label: 'Police', number: '999' },
    { label: 'Ambulance & fire', number: '995' },
  ],
  AE: [
    { label: 'Police', number: '999' },
    { label: 'Ambulance', number: '998' },
    { label: 'Fire', number: '997' },
  ],
  SA: [
    { label: 'Police', number: '999' },
    { label: 'Ambulance', number: '997' },
    { label: 'Fire', number: '998' },
  ],
  BR: [
    { label: 'Police', number: '190' },
    { label: 'Ambulance', number: '192' },
    { label: 'Fire', number: '193' },
  ],
  EG: [
    { label: 'Tourist Police', number: '126' },
    { label: 'Police', number: '122' },
    { label: 'Ambulance', number: '123' },
    { label: 'Fire', number: '180' },
  ],
  MA: [
    { label: 'Police', number: '19' },
    { label: 'Ambulance', number: '15' },
  ],
  ZA: [
    { label: 'Police', number: '10111' },
    { label: 'Ambulance', number: '10177' },
  ],
  CN: [
    { label: 'Police', number: '110' },
    { label: 'Ambulance', number: '120' },
    { label: 'Fire', number: '119' },
  ],
  JP: [
    { label: 'Police', number: '110' },
    { label: 'Ambulance & fire', number: '119' },
  ],
  KR: [
    { label: 'Police', number: '112' },
    { label: 'Ambulance & fire', number: '119' },
  ],
  TW: [
    { label: 'Police', number: '110' },
    { label: 'Ambulance & fire', number: '119' },
  ],
  ID: [
    { label: 'Police', number: '110' },
    { label: 'Ambulance', number: '118' },
    { label: 'Fire', number: '113' },
  ],
  TH: [
    { label: 'Tourist Police', number: '1155' },
    { label: 'Ambulance', number: '1669' },
    { label: 'Police', number: '191' },
  ],
  VN: [
    { label: 'Police', number: '113' },
    { label: 'Ambulance', number: '115' },
    { label: 'Fire', number: '114' },
  ],
  KH: [
    { label: 'Police', number: '117' },
    { label: 'Ambulance', number: '119' },
    { label: 'Fire', number: '118' },
  ],
  LA: [
    { label: 'Police', number: '191' },
    { label: 'Ambulance', number: '195' },
    { label: 'Fire', number: '190' },
  ],
  NP: [
    { label: 'Police', number: '100' },
    { label: 'Ambulance', number: '102' },
    { label: 'Fire', number: '101' },
  ],
  IL: [
    { label: 'Police', number: '100' },
    { label: 'Ambulance', number: '101' },
    { label: 'Fire', number: '102' },
  ],
  PK: [
    { label: 'Police', number: '15' },
    { label: 'Ambulance', number: '1122' },
    { label: 'Fire', number: '16' },
  ],
  CL: [
    { label: 'Police', number: '133' },
    { label: 'Ambulance', number: '131' },
    { label: 'Fire', number: '132' },
  ],
  PE: [
    { label: 'Police', number: '105' },
    { label: 'Ambulance', number: '106' },
    { label: 'Fire', number: '116' },
  ],
}

/** The checked numbers for a country, or null when the app has none to trust. */
export const emergencyNumbersFor = (countryCode: string | undefined): EmergencyNumber[] | null =>
  (countryCode && NUMBERS[countryCode.toUpperCase()]) || null

/** Shown when a country has no checked list, so nobody dials a guessed number. */
export const EMERGENCY_FALLBACK_NOTE =
  'Use the local emergency number. 112 works from most mobile phones.'
