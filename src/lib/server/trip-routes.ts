import { NextResponse } from 'next/server'
import { z } from 'zod'

import { makeCreateExpenseSchema, makeExpenseInputSchema } from '../expense'
import { idsStillInUse } from '../trip/in-use'
import { tripSchema, type Trip } from '../trip/schema'
import { requireTripAccess, type RouteDeps } from './access'
import { errorResponse, parseBody } from './http'
import { normalizeEmail } from './identity'
import type { TripRecord } from './trip-store'

type Ctx<P> = { params: Promise<P> }
type TripCtx = Ctx<{ tripId: string }>
type ExpenseCtx = Ctx<{ tripId: string; id: string }>

const createBody = z.object({ trip: tripSchema, personId: z.string().nullable() })
const putBody = z.object({ trip: tripSchema, updatedAt: z.iso.datetime({ offset: true }) })
const patchBody = z.object({ status: z.enum(['active', 'archived']) })
const memberBody = z.object({ email: z.email(), personId: z.string().nullable() })

const ARCHIVED = () =>
  NextResponse.json(
    { error: 'This trip is archived. Unarchive it to make changes.' },
    { status: 409 },
  )

const unknownPerson = (trip: Trip, personId: string | null): boolean =>
  personId !== null && !trip.people.some((p) => p.id === personId)

const PERSON_422 = () =>
  NextResponse.json(
    { error: 'Pick one of the trip’s travellers.', issues: { personId: ['Unknown traveller'] } },
    { status: 422 },
  )

/**
 * How much one account can store, so a single person (or a runaway script) can't fill
 * the free database for everyone. Generous for real trips.
 */
export interface Limits {
  tripsPerUser: number
  expensesPerTrip: number
  membersPerTrip: number
}

export const DEFAULT_LIMITS: Limits = {
  tripsPerUser: 50,
  expensesPerTrip: 5000,
  membersPerTrip: 30,
}

const LIMIT_409 = (error: string) => NextResponse.json({ error }, { status: 409 })

/**
 * Every trip and expense handler. `deps` is read per request, so production can
 * connect lazily and tests can pass in-memory stores and a stub user.
 */
export const makeTripRoutes = (deps: () => RouteDeps, limits: Limits = DEFAULT_LIMITS) => {
  const run = async (work: () => Promise<NextResponse>): Promise<NextResponse> => {
    try {
      return await work()
    } catch (error: unknown) {
      return errorResponse(error)
    }
  }

  return {
    trips: {
      GET: () =>
        run(async () => {
          const d = deps()
          const user = await d.getUser()
          if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
          const trips = await d.trips.listForUser(user.id)
          return NextResponse.json({ trips }, { headers: { 'Cache-Control': 'no-store' } })
        }),
      POST: (request: Request) =>
        run(async () => {
          const d = deps()
          const user = await d.getUser()
          if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
          const parsed = await parseBody(request, createBody, 'Check the trip details.')
          if (!parsed.ok) return parsed.response
          const { trip, personId } = parsed.value
          if (unknownPerson(trip, personId)) return PERSON_422()
          const owned = (await d.trips.listForUser(user.id)).filter((t) => t.role === 'owner')
          if (owned.length >= limits.tripsPerUser) {
            return LIMIT_409(
              `You can own up to ${limits.tripsPerUser} trips. Delete an old one to make room.`,
            )
          }
          const record: TripRecord = await d.trips.create(
            { userId: user.id, email: user.email },
            trip,
            personId,
          )
          return NextResponse.json({ trip: record }, { status: 201 })
        }),
    },

    trip: {
      GET: (_request: Request, ctx: TripCtx) =>
        run(async () => {
          const access = await requireTripAccess(deps(), (await ctx.params).tripId, 'member')
          if (!access.ok) return access.response
          return NextResponse.json(
            { trip: access.value.record },
            { headers: { 'Cache-Control': 'no-store' } },
          )
        }),
      PUT: (request: Request, ctx: TripCtx) =>
        run(async () => {
          const d = deps()
          const { tripId } = await ctx.params
          const access = await requireTripAccess(d, tripId, 'member')
          if (!access.ok) return access.response
          const parsed = await parseBody(request, putBody, 'Check the trip details.')
          if (!parsed.ok) return parsed.response
          if (access.value.record.status === 'archived') return ARCHIVED()
          const inUse = idsStillInUse(parsed.value.trip, await d.expenses.list(tripId))
          if (inUse.length > 0) {
            return NextResponse.json(
              {
                error: `Expenses still use ${inUse.join(', ')}. Rename it instead of removing it.`,
              },
              { status: 409 },
            )
          }
          const updatedAt = await d.trips.updateConfig(
            tripId,
            parsed.value.trip,
            parsed.value.updatedAt,
          )
          return NextResponse.json({ updatedAt })
        }),
      PATCH: (request: Request, ctx: TripCtx) =>
        run(async () => {
          const d = deps()
          const { tripId } = await ctx.params
          const access = await requireTripAccess(d, tripId, 'owner')
          if (!access.ok) return access.response
          const parsed = await parseBody(request, patchBody)
          if (!parsed.ok) return parsed.response
          await d.trips.setStatus(tripId, parsed.value.status)
          return new NextResponse(null, { status: 204 })
        }),
      DELETE: (_request: Request, ctx: TripCtx) =>
        run(async () => {
          const d = deps()
          const { tripId } = await ctx.params
          const access = await requireTripAccess(d, tripId, 'owner')
          if (!access.ok) return access.response
          await d.trips.remove(tripId)
          return new NextResponse(null, { status: 204 })
        }),
    },

    members: {
      GET: (_request: Request, ctx: TripCtx) =>
        run(async () => {
          const d = deps()
          const { tripId } = await ctx.params
          const access = await requireTripAccess(d, tripId, 'member')
          if (!access.ok) return access.response
          return NextResponse.json({ members: await d.trips.listMembers(tripId) })
        }),
      POST: (request: Request, ctx: TripCtx) =>
        run(async () => {
          const d = deps()
          const { tripId } = await ctx.params
          const access = await requireTripAccess(d, tripId, 'owner')
          if (!access.ok) return access.response
          if (access.value.record.status === 'archived') return ARCHIVED()
          const parsed = await parseBody(request, memberBody, 'Check the email address.')
          if (!parsed.ok) return parsed.response
          if (unknownPerson(access.value.record.trip, parsed.value.personId)) return PERSON_422()
          const members = await d.trips.listMembers(tripId)
          const already = members.some((m) => m.email === normalizeEmail(parsed.value.email))
          if (!already && members.length >= limits.membersPerTrip) {
            return LIMIT_409(`A trip can have up to ${limits.membersPerTrip} people.`)
          }
          await d.trips.addMember(tripId, parsed.value.email, parsed.value.personId)
          return NextResponse.json({ members: await d.trips.listMembers(tripId) }, { status: 201 })
        }),
      DELETE: (request: Request, ctx: TripCtx) =>
        run(async () => {
          const d = deps()
          const { tripId } = await ctx.params
          const access = await requireTripAccess(d, tripId, 'owner')
          if (!access.ok) return access.response
          if (access.value.record.status === 'archived') return ARCHIVED()
          const email = new URL(request.url).searchParams.get('email')
          if (!email) return NextResponse.json({ error: 'Which email?' }, { status: 422 })
          await d.trips.removeMember(tripId, email)
          return new NextResponse(null, { status: 204 })
        }),
    },

    expenses: {
      GET: (_request: Request, ctx: TripCtx) =>
        run(async () => {
          const d = deps()
          const { tripId } = await ctx.params
          const access = await requireTripAccess(d, tripId, 'member')
          if (!access.ok) return access.response
          return NextResponse.json(
            { expenses: await d.expenses.list(tripId) },
            { headers: { 'Cache-Control': 'no-store' } },
          )
        }),
      POST: (request: Request, ctx: TripCtx) =>
        run(async () => {
          const d = deps()
          const { tripId } = await ctx.params
          const access = await requireTripAccess(d, tripId, 'member')
          if (!access.ok) return access.response
          if (access.value.record.status === 'archived') return ARCHIVED()
          const schema = makeCreateExpenseSchema(access.value.record.trip)
          const parsed = await parseBody(request, schema, 'Check the expense details.')
          if (!parsed.ok) return parsed.response
          const { id, ...input } = parsed.value
          // A repeat of a saved expense (an offline phone re-sending) is never refused.
          const { total, has } = await d.expenses.count(tripId, id)
          if (!has && total >= limits.expensesPerTrip) {
            return LIMIT_409(`A trip can have up to ${limits.expensesPerTrip} expenses.`)
          }
          const expense = await d.expenses.create(tripId, input, id)
          return NextResponse.json({ expense }, { status: 201 })
        }),
    },

    expense: {
      PUT: (request: Request, ctx: ExpenseCtx) =>
        run(async () => {
          const d = deps()
          const { tripId, id } = await ctx.params
          const access = await requireTripAccess(d, tripId, 'member')
          if (!access.ok) return access.response
          if (access.value.record.status === 'archived') return ARCHIVED()
          const schema = makeExpenseInputSchema(access.value.record.trip)
          const parsed = await parseBody(request, schema, 'Check the expense details.')
          if (!parsed.ok) return parsed.response
          return NextResponse.json({ expense: await d.expenses.update(tripId, id, parsed.value) })
        }),
      DELETE: (_request: Request, ctx: ExpenseCtx) =>
        run(async () => {
          const d = deps()
          const { tripId, id } = await ctx.params
          const access = await requireTripAccess(d, tripId, 'member')
          if (!access.ok) return access.response
          if (access.value.record.status === 'archived') return ARCHIVED()
          await d.expenses.remove(tripId, id)
          return new NextResponse(null, { status: 204 })
        }),
    },
  }
}

export type TripRoutes = ReturnType<typeof makeTripRoutes>
