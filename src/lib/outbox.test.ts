import { describe, expect, it, vi } from 'vitest'

import { makeExpense } from '../../test/factories'
import type { ExpenseInput } from './expense'
import {
  applyOutbox,
  createOutbox,
  enqueue,
  type KeyValueStorage,
  type OutboxOp,
  type OutboxRequest,
  type SendResult,
} from './outbox'

const input = (overrides: Partial<ExpenseInput> = {}): ExpenseInput => ({
  amount: 650,
  currency: 'THB',
  category: 'food',
  paidFrom: 'ravi',
  loggedBy: 'asha',
  note: 'Seafood at Jomtien',
  spentAt: '2026-11-25T12:00:00.000Z',
  ...overrides,
})

let seq = 0
const op = (request: OutboxRequest): OutboxOp => ({
  ...request,
  seq: ++seq,
  queuedAt: '2026-11-25T12:01:00.000Z',
})

const memoryStorage = (
  initial: Record<string, string> = {},
): KeyValueStorage & {
  data: Record<string, string>
} => {
  const data = { ...initial }
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v
    },
  }
}

describe('enqueue', () => {
  it('folds an edit into a create that has not been sent yet', () => {
    const create = op({ kind: 'create', id: 'a', input: input() })
    const ops = enqueue(
      [create],
      op({ kind: 'update', id: 'a', input: input({ amount: 700 }) }),
      null,
    )
    expect(ops).toHaveLength(1)
    expect(ops[0]).toMatchObject({ kind: 'create', seq: create.seq, input: { amount: 700 } })
  })

  it('cancels a create outright when it is deleted before syncing', () => {
    const ops = enqueue(
      [op({ kind: 'create', id: 'a', input: input() })],
      op({ kind: 'delete', id: 'a' }),
      null,
    )
    expect(ops).toEqual([])
  })

  it('turns an edit of a synced expense followed by a delete into just the delete', () => {
    const ops = enqueue(
      [op({ kind: 'update', id: 'a', input: input() })],
      op({ kind: 'delete', id: 'a' }),
      null,
    )
    expect(ops).toEqual([expect.objectContaining({ kind: 'delete', id: 'a' })])
  })

  it('never folds into the op being sent right now', () => {
    const inFlight = op({ kind: 'create', id: 'a', input: input() })
    const edited = enqueue(
      [inFlight],
      op({ kind: 'update', id: 'a', input: input({ amount: 1 }) }),
      inFlight.seq,
    )
    expect(edited.map((o) => o.kind)).toEqual(['create', 'update'])
    expect(edited[0]).toBe(inFlight)

    const deleted = enqueue([inFlight], op({ kind: 'delete', id: 'a' }), inFlight.seq)
    expect(deleted.map((o) => o.kind)).toEqual(['create', 'delete'])
  })

  it('ignores edits once a delete is queued', () => {
    const ops = [op({ kind: 'delete', id: 'a' })]
    expect(enqueue(ops, op({ kind: 'update', id: 'a', input: input() }), null)).toBe(ops)
  })
})

describe('applyOutbox', () => {
  it('shows queued creates and edits as pending and hides queued deletes', () => {
    const kept = makeExpense({ id: 'kept', spentAt: '2026-11-24T05:00:00.000Z' })
    const edited = makeExpense({ id: 'edited', amount: 100 })
    const gone = makeExpense({ id: 'gone' })
    const shown = applyOutbox(
      [kept, edited, gone],
      [
        op({ kind: 'create', id: 'new', input: input({ spentAt: '2026-11-26T01:00:00.000Z' }) }),
        op({ kind: 'update', id: 'edited', input: input({ amount: 120 }) }),
        op({ kind: 'delete', id: 'gone' }),
      ],
    )
    expect(shown.map((e) => e.id)).toEqual(['new', 'edited', 'kept'])
    expect(shown[0]).toMatchObject({ pending: true, amount: 650 })
    expect(shown[1]).toMatchObject({ pending: true, amount: 120, createdAt: edited.createdAt })
    expect(shown[2].pending).toBeUndefined()
  })

  it('drops an edit to an expense the other phone has deleted', () => {
    expect(applyOutbox([], [op({ kind: 'update', id: 'x', input: input() })])).toEqual([])
  })

  it('does not duplicate a create the server already has', () => {
    const shown = applyOutbox(
      [makeExpense({ id: 'a' })],
      [op({ kind: 'create', id: 'a', input: input() })],
    )
    expect(shown).toHaveLength(1)
  })
})

describe('createOutbox', () => {
  const done = (): SendResult => ({ status: 'done' })

  it('keeps changes on the phone until there is signal, then sends them in order', async () => {
    const storage = memoryStorage()
    let online = false
    const sent: string[] = []
    const send = vi.fn(async (o: OutboxOp): Promise<SendResult> => {
      if (!online) throw new TypeError('Load failed')
      sent.push(`${o.kind}:${o.id}`)
      return done()
    })
    const outbox = createOutbox({ storage, send })

    outbox.add({ kind: 'create', id: 'a', input: input() })
    outbox.add({ kind: 'delete', id: 'old' })
    expect(await outbox.flush()).toEqual({ synced: 0, pending: 2 })
    expect(outbox.isPending('a')).toBe(true)

    // A fresh outbox (the app was closed and reopened) still has both.
    const reopened = createOutbox({ storage, send })
    expect(reopened.getSnapshot()).toHaveLength(2)

    online = true
    expect(await reopened.flush()).toEqual({ synced: 2, pending: 0 })
    expect(sent).toEqual(['create:a', 'delete:old'])
    expect(JSON.parse(storage.data['trip-outbox-v1'])).toEqual([])
  })

  it('runs one flush at a time, so online and focus firing together send once', async () => {
    let release: () => void = () => undefined
    const send = vi.fn(
      () => new Promise<SendResult>((resolve) => (release = () => resolve(done()))),
    )
    const outbox = createOutbox({ storage: memoryStorage(), send })
    outbox.add({ kind: 'create', id: 'a', input: input() })

    const first = outbox.flush()
    const second = outbox.flush()
    expect(second).toBe(first)
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1))
    release()
    await first
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('sends an edit made while the create was in flight as a follow-up update', async () => {
    let release: () => void = () => undefined
    const sent: OutboxOp[] = []
    const send = vi.fn((o: OutboxOp) => {
      sent.push(o)
      if (sent.length > 1) return Promise.resolve(done())
      return new Promise<SendResult>((resolve) => (release = () => resolve(done())))
    })
    const outbox = createOutbox({ storage: memoryStorage(), send })
    outbox.add({ kind: 'create', id: 'a', input: input() })
    const flushing = outbox.flush()
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1))

    outbox.add({ kind: 'update', id: 'a', input: input({ amount: 999 }) })
    release()
    await flushing

    expect(sent.map((o) => o.kind)).toEqual(['create', 'update'])
    expect(sent[1]).toMatchObject({ input: { amount: 999 } })
    expect(outbox.getSnapshot()).toEqual([])
  })

  it('drops a change the server refuses and reports it', async () => {
    const onRejected = vi.fn()
    const outbox = createOutbox({
      storage: memoryStorage(),
      send: async () => ({ status: 'rejected', message: 'Check the expense details.' }),
      onRejected,
    })
    outbox.add({ kind: 'create', id: 'a', input: input() })
    expect(await outbox.flush()).toEqual({ synced: 0, pending: 0 })
    expect(onRejected).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'a' }),
      'Check the expense details.',
    )
  })

  it('reports each accepted op so the cache can take the server copy', async () => {
    const onSent = vi.fn()
    const expense = makeExpense({ id: 'a' })
    const outbox = createOutbox({
      storage: memoryStorage(),
      send: async () => ({ status: 'done', expense }),
      onSent,
    })
    outbox.add({ kind: 'create', id: 'a', input: input() })
    await outbox.flush()
    expect(onSent).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), {
      status: 'done',
      expense,
    })
  })

  it('starts empty when stored data is unreadable, and still works without storage', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const broken = createOutbox({
      storage: memoryStorage({ 'trip-outbox-v1': '{not json' }),
      send: async () => done(),
    })
    expect(broken.getSnapshot()).toEqual([])
    expect(error).toHaveBeenCalled()
    error.mockRestore()

    const memoryOnly = createOutbox({ storage: null, send: async () => ({ status: 'retry' }) })
    memoryOnly.add({ kind: 'create', id: 'a', input: input() })
    expect(memoryOnly.isPending('a')).toBe(true)
  })
})
