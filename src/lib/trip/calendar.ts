/** Small calendar helpers for date keys (`YYYY-MM-DD`) and clock times (`HH:MM`). */

/** `YYYY-MM-DD` one day after `date`. */
export const nextDate = (date: string): string => {
  const d = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return date
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** Every date from `first` to `last`, inclusive (empty when out of order or invalid). */
export const datesBetween = (first: string, last: string): string[] => {
  const out: string[] = []
  let current = first
  for (let i = 0; i < 366 && current <= last && /^\d{4}-\d{2}-\d{2}$/.test(current); i += 1) {
    out.push(current)
    current = nextDate(current)
  }
  return out
}

/** `HH:MM` → minutes after midnight, or null when it isn't a time. */
export const minutesOf = (time: string): number | null => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time)
  if (!match) return null
  const minutes = Number(match[1]) * 60 + Number(match[2])
  return minutes < 1440 ? minutes : null
}
