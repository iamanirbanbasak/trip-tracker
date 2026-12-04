/**
 * Changes saved on this phone first and sent to the server when there is signal.
 *
 * Every add, edit and delete goes through here, so a save on a ferry with no
 * bars behaves exactly like one in the hotel: it shows straight away and syncs
 * later. Pure logic with storage and sending injected, so it runs in tests.
 */
import type { Expense, ExpenseInput, LocalExpense } from './expense'

export type OutboxRequest =
  | { kind: 'create'; id: string; input: ExpenseInput }
  | { kind: 'update'; id: string; input: ExpenseInput }
  | { kind: 'delete'; id: string }

export type OutboxOp = OutboxRequest & {
  /** Increases with every queued change; identifies one op even when ids repeat. */
  seq: number
  queuedAt: string
}

/**
 * - `done`: the server applied it (or it no longer matters, e.g. deleting a gone row).
 * - `retry`: no signal, a timeout or a server hiccup; keep it and try later.
 * - `rejected`: the server refused it for good; drop it and tell the person.
 */
export type SendResult =
  | { status: 'done'; expense?: Expense }
  | { status: 'retry' }
  | { status: 'rejected'; message: string }

export interface KeyValueStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/**
 * Queue a change, folding it into an earlier change to the same expense where
 * that is safe. An op that is being sent right now (`lockedSeq`) is never
 * folded into, because the server may already be applying it.
 */
export const enqueue = (ops: OutboxOp[], op: OutboxOp, lockedSeq: number | null): OutboxOp[] => {
  const targetIndex = ops.findLastIndex((o) => o.id === op.id && o.seq !== lockedSeq)
  const target = targetIndex === -1 ? undefined : ops[targetIndex]
  if (!target || op.kind === 'create') return [...ops, op]

  if (op.kind === 'update') {
    // Nothing to edit once a delete is queued; otherwise keep the op's kind, new values.
    if (target.kind === 'delete') return ops
    return ops.map((o, i) => (i === targetIndex ? { ...o, input: op.input } : o))
  }

  // A delete of something the server has never seen cancels it outright.
  if (target.kind === 'create') return ops.filter((_, i) => i !== targetIndex)
  if (target.kind === 'delete') return ops
  return ops.map((o, i) => (i === targetIndex ? op : o))
}

const byNewest = (a: Expense, b: Expense) => b.spentAt.localeCompare(a.spentAt)

/** What this phone should show: the server's list with every queued change applied. */
export const applyOutbox = (server: Expense[], ops: OutboxOp[]): LocalExpense[] => {
  if (ops.length === 0) return server
  const shown = new Map<string, LocalExpense>(server.map((e) => [e.id, e]))
  for (const op of ops) {
    if (op.kind === 'delete') {
      shown.delete(op.id)
      continue
    }
    const current = shown.get(op.id)
    if (op.kind === 'update' && !current) continue
    shown.set(op.id, {
      createdAt: current?.createdAt ?? op.queuedAt,
      updatedAt: op.queuedAt,
      ...op.input,
      id: op.id,
      pending: true,
    })
  }
  return [...shown.values()].sort(byNewest)
}

const isOp = (value: unknown): value is OutboxOp => {
  if (typeof value !== 'object' || value === null) return false
  const o = value as Partial<OutboxOp>
  return (
    typeof o.id === 'string' &&
    typeof o.seq === 'number' &&
    (o.kind === 'create' || o.kind === 'update' || o.kind === 'delete')
  )
}

export interface FlushResult {
  /** Ops the server accepted in this flush. */
  synced: number
  /** Ops still waiting afterwards. */
  pending: number
}

export interface Outbox {
  getSnapshot(): OutboxOp[]
  subscribe(listener: () => void): () => void
  add(request: OutboxRequest): void
  /** Send queued ops in order until one needs signal. Only one flush runs at a time. */
  flush(): Promise<FlushResult>
  /** Whether any change to this expense is still waiting for the server. */
  isPending(id: string): boolean
}

export const createOutbox = ({
  storage,
  send,
  onSent,
  onRejected,
  key = 'trip-outbox-v1',
  now = () => new Date(),
}: {
  storage: KeyValueStorage | null
  send: (op: OutboxOp) => Promise<SendResult>
  /** Called after the server accepts an op, before it leaves the queue. */
  onSent?: (op: OutboxOp, result: Extract<SendResult, { status: 'done' }>) => void
  onRejected?: (op: OutboxOp, message: string) => void
  key?: string
  now?: () => Date
}): Outbox => {
  const read = (): OutboxOp[] => {
    try {
      const parsed: unknown = JSON.parse(storage?.getItem(key) ?? '[]')
      return Array.isArray(parsed) ? parsed.filter(isOp) : []
    } catch (error: unknown) {
      console.error('Could not read unsynced expenses on this phone', error)
      return []
    }
  }

  let ops = read()
  let lockedSeq: number | null = null
  let flushing: Promise<FlushResult> | null = null
  const listeners = new Set<() => void>()

  const write = (next: OutboxOp[]) => {
    ops = next
    try {
      storage?.setItem(key, JSON.stringify(ops))
    } catch (error: unknown) {
      // Still kept in memory, so it syncs as long as the app stays open.
      console.error('Could not store unsynced expenses on this phone', error)
    }
    listeners.forEach((listener) => listener())
  }

  const runFlush = async (): Promise<FlushResult> => {
    let synced = 0
    while (ops.length > 0) {
      const op = ops[0]
      lockedSeq = op.seq
      let result: SendResult
      try {
        result = await send(op)
      } catch (error: unknown) {
        console.warn('Sync attempt failed; will retry', error)
        result = { status: 'retry' }
      } finally {
        lockedSeq = null
      }
      if (result.status === 'retry') break
      if (result.status === 'done') {
        synced += 1
        onSent?.(op, result)
      } else {
        console.error('Server refused a queued change', op, result.message)
        onRejected?.(op, result.message)
      }
      write(ops.filter((o) => o.seq !== op.seq))
    }
    return { synced, pending: ops.length }
  }

  return {
    getSnapshot: () => ops,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    add(request) {
      const seq = Math.max(0, ...ops.map((o) => o.seq)) + 1
      write(enqueue(ops, { ...request, seq, queuedAt: now().toISOString() }, lockedSeq))
    },
    flush() {
      flushing ??= runFlush().finally(() => {
        flushing = null
      })
      return flushing
    },
    isPending: (id) => ops.some((o) => o.id === id),
  }
}
