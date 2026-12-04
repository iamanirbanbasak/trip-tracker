const dateKeyFormatters = new Map<string, Intl.DateTimeFormat>()

const dateKeyFormatter = (timeZone: string): Intl.DateTimeFormat => {
  const cached = dateKeyFormatters.get(timeZone)
  if (cached) return cached
  const created = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  dateKeyFormatters.set(timeZone, created)
  return created
}

/** `YYYY-MM-DD` for the instant as seen in the given zone. */
export const dateKeyIn = (instant: Date | string, timeZone: string): string =>
  dateKeyFormatter(timeZone).format(typeof instant === 'string' ? new Date(instant) : instant)

/** `HH:mm` for the instant in the given zone. */
export const timeIn = (instant: Date | string, timeZone: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(typeof instant === 'string' ? new Date(instant) : instant)

const offsetFormatters = new Map<string, Intl.DateTimeFormat>()

/** Minutes east of UTC in force in `timeZone` at `instant` (e.g. 330 for India). */
export const zoneOffsetMinutes = (instant: Date, timeZone: string): number => {
  let formatter = offsetFormatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    offsetFormatters.set(timeZone, formatter)
  }
  const name = formatter.formatToParts(instant).find((p) => p.type === 'timeZoneName')?.value
  const match = name?.match(/GMT([+-])(\d{2}):(\d{2})/)
  if (!match) return 0 // plain "GMT"
  const minutes = Number(match[2]) * 60 + Number(match[3])
  return match[1] === '-' ? -minutes : minutes
}

const MINUTE = 60_000

/**
 * ISO instant for a wall-clock date + time in any IANA zone, e.g.
 * ('2026-11-23', '14:00', 'Asia/Bangkok'). A time that doesn't exist because
 * the clocks sprang forward resolves to the first instant after the gap.
 */
export const zonedIso = (dateKey: string, time: string, timeZone: string): string => {
  const [y, mo, d] = dateKey.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  const offsetAt = (t: number) => zoneOffsetMinutes(new Date(t), timeZone) * MINUTE
  const first = guess - offsetAt(guess)
  const second = guess - offsetAt(first)
  const landed = new Date(second)
  if (dateKeyIn(landed, timeZone) === dateKey && timeIn(landed, timeZone) === time) {
    return landed.toISOString()
  }
  // In a gap: the two candidates straddle the change; find the first minute after it.
  let lo = Math.min(first, second)
  let hi = Math.max(first, second)
  const after = offsetAt(hi)
  while (hi - lo > MINUTE) {
    const mid = lo + Math.floor((hi - lo) / 2 / MINUTE) * MINUTE
    if (offsetAt(mid) === after) hi = mid
    else lo = mid
  }
  return new Date(hi).toISOString()
}

export const minutesToTime = (minutes: number): string => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** `Mon 23 Nov` from a date key, independent of the viewer's own zone. */
export const formatDayLabel = (dateKey: string): string =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(`${dateKey}T00:00:00Z`))

/** `in 25 min`, `in 3 h 20 min`, `in 2 days 4 h`; `now` under a minute. */
export const formatCountdown = (ms: number): string => {
  const totalMinutes = Math.floor(ms / 60_000)
  if (totalMinutes < 1) return 'now'
  const days = Math.floor(totalMinutes / 1440)
  const hours = Math.floor((totalMinutes % 1440) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return `in ${days} ${days === 1 ? 'day' : 'days'}${hours ? ` ${hours} h` : ''}`
  if (hours > 0) return `in ${hours} h${minutes ? ` ${minutes} min` : ''}`
  return `in ${minutes} min`
}

const dayMonth = (dateKey: string, withYear: boolean): string =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  }).format(new Date(`${dateKey}T00:00:00Z`))

/** `22 Nov–2 Dec 2026`, `28–31 Mar 2026`, `30 Dec 2026–2 Jan 2027`. */
export const formatDateRange = (first: string, last: string): string => {
  const sameYear = first.slice(0, 4) === last.slice(0, 4)
  const sameMonth = sameYear && first.slice(5, 7) === last.slice(5, 7)
  if (sameMonth) return `${Number(first.slice(8))}–${dayMonth(last, true)}`
  return `${dayMonth(first, !sameYear)}–${dayMonth(last, true)}`
}
