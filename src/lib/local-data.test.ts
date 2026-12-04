import { describe, expect, it } from 'vitest'

import { adoptLegacyData, clearUserData, localKeys } from './local-data'

const memoryStorage = (entries: Record<string, string>) => {
  const data = new Map(Object.entries(entries))
  return {
    get length() {
      return data.size
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    keys: () => [...data.keys()],
  }
}

describe('localKeys', () => {
  it('namespaces everything on this phone by user and trip', () => {
    expect(localKeys('u1', 't1')).toEqual({
      outbox: 'outbox:u1:t1',
      list: 'expenses:u1:t1',
      logger: 'logger:u1:t1',
    })
  })
})

describe('clearUserData', () => {
  it("removes only the signed-out user's data", () => {
    const storage = memoryStorage({
      'outbox:u1:t1': '[]',
      'expenses:u1:t2': '[]',
      'logger:u1:t1': 'asha',
      'outbox:u2:t1': '[]',
      'trip-logger': 'asha',
    })
    expect(clearUserData(storage, 'u1')).toBe(3)
    expect(storage.keys()).toEqual(['outbox:u2:t1', 'trip-logger'])
  })
})

describe('clearUserData keeping unsynced expenses', () => {
  it('wipes the cached list and logger but keeps the outbox', () => {
    const storage = memoryStorage({
      'outbox:u1:t1': '[{"id":"x"}]',
      'expenses:u1:t1': '[]',
      'logger:u1:t1': 'asha',
    })
    expect(clearUserData(storage, 'u1', { keepOutbox: true })).toBe(2)
    expect(storage.keys()).toEqual(['outbox:u1:t1'])
  })
})

describe('adoptLegacyData', () => {
  it("moves the old app's unsynced expenses into this trip and drops its other leftovers", () => {
    const storage = memoryStorage({
      'trip-outbox-v1': '[{"id":"a"}]',
      'trip-expenses-cache-v1': '[]',
      'trip-logger': 'asha',
      'outbox:u2:t9': '[]',
    })
    expect(adoptLegacyData(storage, localKeys('u1', 't1'))).toBe(true)
    expect(storage.getItem('outbox:u1:t1')).toBe('[{"id":"a"}]')
    expect(storage.keys().sort()).toEqual(['outbox:u1:t1', 'outbox:u2:t9'])
  })

  it('adds to changes already waiting instead of overwriting them', () => {
    const storage = memoryStorage({
      'trip-outbox-v1': '[{"id":"old"}]',
      'outbox:u1:t1': '[{"id":"new"}]',
    })
    adoptLegacyData(storage, localKeys('u1', 't1'))
    expect(JSON.parse(storage.getItem('outbox:u1:t1') ?? '[]')).toEqual([
      { id: 'old' },
      { id: 'new' },
    ])
  })

  it('does nothing on a phone that never ran the old app', () => {
    const storage = memoryStorage({ 'outbox:u1:t1': '[]' })
    expect(adoptLegacyData(storage, localKeys('u1', 't1'))).toBe(false)
    expect(storage.keys()).toEqual(['outbox:u1:t1'])
  })
})
