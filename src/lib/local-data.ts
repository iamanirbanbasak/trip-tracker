/**
 * Everything this phone keeps for a trip (the unsynced outbox, the last expense
 * list, who is logging) is stored per user and trip, so two people or two trips
 * on one phone never mix, and signing out can wipe one person's data.
 */

export interface LocalKeys {
  outbox: string
  list: string
  logger: string
}

export const localKeys = (userId: string, tripId: string): LocalKeys => ({
  outbox: `outbox:${userId}:${tripId}`,
  list: `expenses:${userId}:${tripId}`,
  logger: `logger:${userId}:${tripId}`,
})

/** The parts of `Storage` this needs (so tests can pass a plain object). */
export interface ClearableStorage {
  readonly length: number
  key(index: number): string | null
  removeItem(key: string): void
}

/**
 * Remove every key this phone holds for `userId`; returns how many were removed.
 * `keepOutbox` keeps only changes not yet sent, so nothing typed in is lost.
 */
export const clearUserData = (
  storage: ClearableStorage,
  userId: string,
  { keepOutbox = false }: { keepOutbox?: boolean } = {},
): number => {
  const marker = `:${userId}:`
  const doomed: string[] = []
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (!key?.includes(marker)) continue
    if (keepOutbox && key.startsWith('outbox:')) continue
    doomed.push(key)
  }
  doomed.forEach((key) => storage.removeItem(key))
  return doomed.length
}

/** Keys the single-trip version of the app used before accounts existed. */
const LEGACY = { outbox: 'trip-outbox-v1', list: 'trip-expenses-cache-v1', logger: 'trip-logger' }

export interface LegacyStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const parseList = (raw: string | null): unknown[] => {
  try {
    const value: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(value) ? value : []
  } catch (error: unknown) {
    console.warn('Ignoring unreadable saved changes from the old app', error)
    return []
  }
}

/** Number queued changes 1, 2, 3… again after two lists are joined, keeping their order. */
const renumber = (ops: unknown[]): unknown[] =>
  ops.map((op, i) =>
    typeof op === 'object' && op !== null && 'seq' in op ? { ...op, seq: i + 1 } : op,
  )

/**
 * The first trip opened after the upgrade takes over the old app's unsynced
 * changes (they can only belong to the trip it tracked; the server checks each
 * one), and the old cached list and "who's logging" are dropped. Returns
 * whether anything from the old app was found.
 */
export const adoptLegacyData = (storage: LegacyStorage, keys: LocalKeys): boolean => {
  const legacyOutbox = storage.getItem(LEGACY.outbox)
  const found = [LEGACY.outbox, LEGACY.list, LEGACY.logger].some(
    (key) => storage.getItem(key) !== null,
  )
  if (legacyOutbox !== null) {
    const old = parseList(legacyOutbox)
    if (old.length > 0) {
      const current = parseList(storage.getItem(keys.outbox))
      const merged = current.length > 0 ? renumber([...old, ...current]) : old
      storage.setItem(keys.outbox, JSON.stringify(merged))
    }
  }
  storage.removeItem(LEGACY.outbox)
  storage.removeItem(LEGACY.list)
  storage.removeItem(LEGACY.logger)
  return found
}
