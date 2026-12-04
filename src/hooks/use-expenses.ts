'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import useSWR, { mutate as mutateCache } from 'swr'
import { toast } from 'sonner'

import type { Expense, ExpenseInput, LocalExpense } from '@/lib/expense'
import { adoptLegacyData, localKeys } from '@/lib/local-data'
import { formatMoney } from '@/lib/money'
import {
  applyOutbox,
  createOutbox,
  type KeyValueStorage,
  type Outbox,
  type OutboxOp,
  type OutboxRequest,
  type SendResult,
} from '@/lib/outbox'

const REFRESH_MS = 15_000
/** How long a save waits for the server before saying "saved on this phone". */
const SAVE_WAIT_MS = 4_000
/** A request on one bar of signal can hang for minutes; give up and queue it. */
const REQUEST_TIMEOUT_MS = 15_000

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** `synced`: the server has it. `queued`: kept on this phone, sent when there's signal. */
export type SaveOutcome = 'synced' | 'queued'

const browserStorage = (): KeyValueStorage | null => {
  // The server renders this hook too; it has no phone storage and never sends the outbox.
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch (error: unknown) {
    console.warn(
      'No storage on this phone; unsynced expenses live only while the app is open',
      error,
    )
    return null
  }
}

const describeOp = (op: OutboxOp): string =>
  op.kind === 'delete'
    ? 'A delete'
    : `${formatMoney(op.input.amount, op.input.currency)}${op.input.note ? ` (${op.input.note})` : ''}`

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** One user's view of one trip on this phone: its URL, outbox and saved list. */
interface Scope {
  url: string
  /** Cache key per user and trip, so one person's list is never shown to another. */
  swrKey: readonly [string, string, string]
  outbox: Outbox
  readCachedList(): Expense[] | undefined
  rememberList(list: Expense[]): void
  fetchList(): Promise<Expense[]>
}

const makeScope = (tripId: string, userId: string): Scope => {
  const url = `/api/trips/${encodeURIComponent(tripId)}/expenses`
  const keys = localKeys(userId, tripId)
  const swrKey = ['expenses', userId, tripId] as const
  if (typeof window !== 'undefined') {
    try {
      adoptLegacyData(window.localStorage, keys)
    } catch (error: unknown) {
      console.warn('Could not take over the old app’s saved data', error)
    }
  }

  const readCachedList = (): Expense[] | undefined => {
    try {
      const raw = browserStorage()?.getItem(keys.list)
      return raw ? (JSON.parse(raw) as Expense[]) : undefined
    } catch (error: unknown) {
      console.warn('Could not read the saved expense list', error)
      return undefined
    }
  }

  const rememberList = (list: Expense[]) => {
    try {
      browserStorage()?.setItem(keys.list, JSON.stringify(list))
    } catch (error: unknown) {
      console.warn('Could not save the expense list on this phone', error)
    }
  }

  const fetchList = async (): Promise<Expense[]> => {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status)
    }
    const { expenses } = (await res.json()) as { expenses: Expense[] }
    rememberList(expenses)
    return expenses
  }

  const requestFor = (op: OutboxOp): { url: string; init: RequestInit } => {
    const headers = { 'Content-Type': 'application/json' }
    if (op.kind === 'create') {
      return {
        url,
        init: { method: 'POST', headers, body: JSON.stringify({ ...op.input, id: op.id }) },
      }
    }
    const item = `${url}/${encodeURIComponent(op.id)}`
    if (op.kind === 'update') {
      return { url: item, init: { method: 'PUT', headers, body: JSON.stringify(op.input) } }
    }
    return { url: item, init: { method: 'DELETE' } }
  }

  /** Send one queued change and decide whether to keep, drop or retry it. */
  const send = async (op: OutboxOp): Promise<SendResult> => {
    const request = requestFor(op)
    let res: Response
    try {
      res = await fetch(request.url, {
        ...request.init,
        cache: 'no-store',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    } catch (error: unknown) {
      console.warn(`No connection for ${op.kind} ${op.id}; kept on this phone`, error)
      return { status: 'retry' }
    }
    if (res.ok) {
      if (op.kind === 'delete') return { status: 'done' }
      const { expense } = (await res.json()) as { expense: Expense }
      return { status: 'done', expense }
    }
    // Already gone (e.g. deleted on the other phone): nothing left to do.
    if (res.status === 404 && op.kind === 'delete') return { status: 'done' }
    if (res.status === 404) {
      return { status: 'rejected', message: 'It was deleted on another phone.' }
    }
    // Signed out meanwhile: keep it until sign-in comes back.
    if (res.status === 401) return { status: 'retry' }
    if (res.status >= 500 || res.status === 408 || res.status === 429) return { status: 'retry' }
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    return { status: 'rejected', message: body.error ?? `Request failed (${res.status})` }
  }

  /** Put the server's copy into the shared list so it doesn't blink out before the next poll. */
  const takeServerCopy = (op: OutboxOp, expense: Expense | undefined) => {
    void mutateCache<Expense[]>(
      swrKey,
      (current = []) => {
        const others = current.filter((e) => e.id !== op.id)
        const next =
          op.kind === 'delete' || !expense
            ? others
            : [expense, ...others].sort((a, b) => b.spentAt.localeCompare(a.spentAt))
        rememberList(next)
        return next
      },
      { revalidate: false },
    )
  }

  const outbox = createOutbox({
    storage: browserStorage(),
    key: keys.outbox,
    send,
    onSent: (op, result) => takeServerCopy(op, result.expense),
    onRejected: (op, message) =>
      toast.error(`${describeOp(op)} could not sync`, { description: message }),
  })

  return { url, swrKey, outbox, readCachedList, rememberList, fetchList }
}

const scopes = new Map<string, Scope>()
const scopeFor = (tripId: string, userId: string): Scope => {
  const id = `${userId}:${tripId}`
  let scope = scopes.get(id)
  if (!scope) {
    scope = makeScope(tripId, userId)
    scopes.set(id, scope)
  }
  return scope
}

const NO_OPS: OutboxOp[] = []
const getServerSnapshot = () => NO_OPS

/**
 * The trip's shared expense list, polled so every phone stays in step. Every
 * change is saved on this phone first and synced when there is signal, so the
 * app works on ferries, in minivans and in airplane mode.
 */
export const useExpenses = (tripId: string, userId: string) => {
  const scope = scopeFor(tripId, userId)
  const [fallbackData] = useState(() =>
    typeof window === 'undefined' ? undefined : scope.readCachedList(),
  )
  const flushNow = () => {
    void scope.outbox.flush()
  }
  const { data, error, isLoading, mutate } = useSWR<Expense[], ApiError>(
    scope.swrKey,
    () => scope.fetchList(),
    {
      refreshInterval: REFRESH_MS,
      revalidateOnFocus: true,
      keepPreviousData: true,
      fallbackData,
      // A successful poll means there's signal: send anything that was waiting.
      onSuccess: flushNow,
    },
  )
  const ops = useSyncExternalStore(
    scope.outbox.subscribe,
    scope.outbox.getSnapshot,
    getServerSnapshot,
  )

  useEffect(() => {
    const flush = () => {
      void scope.outbox.flush()
    }
    flush()
    const onVisible = () => {
      if (document.visibilityState === 'visible') flush()
    }
    window.addEventListener('online', flush)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', flush)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [scope])

  const expenses: LocalExpense[] = useMemo(() => applyOutbox(data ?? [], ops), [data, ops])

  /** Queue a change, try to send it, and say whether it reached the server in time. */
  const queue = async (request: OutboxRequest): Promise<SaveOutcome> => {
    scope.outbox.add(request)
    await Promise.race([scope.outbox.flush(), wait(SAVE_WAIT_MS)])
    return scope.outbox.isPending(request.id) ? 'queued' : 'synced'
  }

  const add = (input: ExpenseInput): Promise<SaveOutcome> =>
    queue({ kind: 'create', id: crypto.randomUUID(), input })
  const update = (id: string, input: ExpenseInput): Promise<SaveOutcome> =>
    queue({ kind: 'update', id, input })
  const remove = (id: string): Promise<SaveOutcome> => queue({ kind: 'delete', id })

  return {
    expenses,
    /** Changes on this phone the server hasn't got yet. */
    pendingCount: new Set(ops.map((o) => o.id)).size,
    /** When the list came from this phone's copy and the server can't be reached. */
    offline: Boolean(error) && data !== undefined,
    error,
    isLoading,
    add,
    update,
    remove,
    sync: () => scope.outbox.flush(),
    refresh: mutate,
  }
}
