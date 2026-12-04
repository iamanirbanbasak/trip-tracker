# Public usage, Plan 2 of 5: accounts, trips and data isolation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (the owner chose
> Native). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** People sign in with Google through Better Auth. Trips and their members live in Postgres,
and every API call only reaches trips the signed-in user belongs to.

**Architecture:**

- **One SQL interface:** stores talk to Postgres through a small tagged-template `SqlTag`. That is
  Neon's `neon()` in production and an in-process PGlite adapter in tests, so the real SQL is
  exercised without any credentials.
- **Route handlers come from factories** (`makeTripRoutes({ getUser, stores })`). Tests inject a
  stub user and PGlite stores; the route files export the factories with production defaults.
- **Better Auth sits behind one function**, `getSessionUser()`. Its Google sign-in is verified at
  the end, when the owner adds credentials.

**Tech Stack:** Next.js 16.4.6, React 19.3, Zod 4, Better Auth 1.7.29 (Google provider, Kysely
adapter over `@neondatabase/serverless` `Pool`), `@neondatabase/serverless` `neon()` for app SQL,
`@electric-sql/pglite` (tests only), Vitest.

**Spec:** [`docs/superpowers/specs/2026-12-02-public-usage-design.md`](../specs/2026-12-02-public-usage-design.md)
(sections 5.2, 5.3, 5.4, 5.7, 5.9, 5.10, 5.8 steps 3 and 5; build stage 2).

## Global Constraints

- **Branch:** work on `public-usage` only. Never push or deploy, and never touch `main`.
- **No database during the build:** never connect to the `DATABASE_URL` in `.env.local` (it is
  production). No step in this plan needs credentials. Tests use PGlite only.
- **Zero cost:** free tiers and open-source libraries only.
- **Read the docs first:** read `node_modules/next/dist/docs/` before routing work. Middleware is
  `src/proxy.ts`, exporting `proxy`. `error.tsx` receives `{ error: unknown, retry }`.
- **TypeScript:**
  - strict, with no `any`
  - named exports (Next.js file conventions excepted)
  - `catch (error: unknown)`
  - Result types for expected failures
  - 100-character lines
- **Isolation rule:** every trip and expense read or write goes through `requireTripAccess`. A
  non-member gets **404**, never 403.
- **Ids:** trip ids are 21-character random URL-safe strings.
- **Keep the existing data:** the existing `expenses` columns are never dropped or rewritten.
- **"Green" at the end of every task:** `npm run lint && npm run typecheck && npm test`.
- **Commits:** imperative titles under 50 characters, ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A user guesses or copies another user's trip id** into any URL or API. They get 404 on
   every method, and the response never reveals that the trip exists. _Isolation tests in Task 5._
2. **A retried expense create whose id already exists in another trip** must not return or
   reveal that other trip's expense. _Test in Task 3._
3. **Writes to an archived trip** (add, edit or delete an expense; edit the trip) are refused with
   409, while reads still work. _Tests in Tasks 3 and 5._
4. **Invite matching:** `J.Doe+trip@gmail.com` claims an invite for `jdoe@googlemail.com`, but
   only from a Google-verified email. Non-Gmail addresses match only when identical, ignoring
   case. _Tests in Tasks 2 and 4._
5. **Signing out on a shared phone** leaves no cached trip, expense list or outbox from that
   user. _Test in Task 7._

---

### Task 1: SQL interface, migrations and PGlite test database

**Files:**

- Create: `src/lib/server/sql.ts`, `src/lib/server/sql.test.ts`
- Create: `migrations/001_trips.sql`, `migrations/002_expense_trip_required.sql`
- Create: `src/lib/server/migrate.ts`, `scripts/db-migrate.ts`
- Create: `test/pglite.ts`
- Modify: `package.json` (`"db:migrate": "tsx scripts/db-migrate.ts"`)

**Interfaces:**

- Produces:
  - `type SqlTag = <T = Record<string, unknown>>(strings: TemplateStringsArray, ...values: unknown[]) => Promise<T[]>`
  - `neonSql(url): SqlTag`
  - `runAppMigrations(sql: SqlTag, dir?: string): Promise<string[]>` (returns the applied names)
- Produces, in `test/pglite.ts`:
  - `makeTestSql(): Promise<{ sql: SqlTag; close: () => Promise<void> }>`. It builds a fresh
    in-memory PGlite, adapts the tagged template to `query(text, params)` with `$n` placeholders,
    creates a minimal `"user"` table (`id text primary key, email text, "emailVerified" boolean, name text`)
    as Better Auth would, and runs the app migrations.
- `001_trips.sql`:
  - creates `expenses` if it doesn't exist (today's columns)
  - creates
    `trips(id text pk, owner_id text not null, status text not null default 'active' check in ('active','archived'), config jsonb not null, schema_version int not null, created_at, updated_at, archived_at timestamptz null)`
  - creates
    `trip_members(trip_id text references trips on delete cascade, email text not null, user_id text null, role text check in ('owner','member'), person_id text null, primary key (trip_id, email))`
    with an index on `user_id`
  - `ALTER TABLE expenses ADD COLUMN IF NOT EXISTS trip_id text REFERENCES trips(id) ON DELETE CASCADE`
- `002_expense_trip_required.sql`: `ALTER TABLE expenses ALTER COLUMN trip_id SET NOT NULL` plus
  `CREATE INDEX IF NOT EXISTS expenses_trip_spent ON expenses (trip_id, spent_at DESC)`.
- The runner keeps applied names in `app_migrations(name text primary key, applied_at timestamptz)`,
  applies files in name order, and stops at the first failure without recording it. If 002 fails
  on a database with un-backfilled rows, the error message must say
  `run scripts/migrate-thailand-trip.ts first`.
- `scripts/db-migrate.ts` reads `DATABASE_URL` and does three things:
  1. runs Better Auth's `getMigrations(authOptions).runMigrations()`
  2. runs `runAppMigrations`
  3. refuses to run when `DATABASE_URL` is unset

- [ ] **Step 1: Write the failing tests in `sql.test.ts`, using `makeTestSql`.**
  - `it('applies migrations once and records them')`: the first run returns
    `['001_trips.sql','002_expense_trip_required.sql']`, and a second run returns `[]`.
  - `it('refuses 002 while expenses have no trip')`:
    - Run 001 only (by pointing it at a temp dir that holds just 001).
    - Insert an expense with no `trip_id`.
    - Then 002 rejects with `/migrate-thailand-trip/`.
  - `it('keeps existing expense columns')`: an expense row inserted before 001 is unchanged after
    it.
- [ ] **Step 2: Run them.** `npx vitest run src/lib/server/sql.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `sql.ts`, the migration SQL files, `migrate.ts`, `test/pglite.ts` and
      the script.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Add SQL migrations for trips and members"`

### Task 2: Email matching and trip ids

**Files:**

- Create: `src/lib/server/identity.ts`, `src/lib/server/identity.test.ts`

**Interfaces:**

- Produces:
  - `normalizeEmail(email: string): string`. Lower-cases and trims. For `gmail.com` and
    `googlemail.com`, it strips dots and the `+tag` from the local part and maps the domain to
    `gmail.com`.
  - `newTripId(): string`. 21 characters from `[A-Za-z0-9_-]`, using `crypto.getRandomValues`.

- [ ] **Step 1: Write the tests.**
  - `normalizeEmail('J.Doe+trip@GoogleMail.com')` is `'jdoe@gmail.com'`.
  - `normalizeEmail(' Sam@Example.org ')` is `'sam@example.org'`.
  - `normalizeEmail('s.am+x@example.org')` is `'s.am+x@example.org'`.
  - `newTripId()` matches `/^[A-Za-z0-9_-]{21}$/`, and 1,000 calls produce 1,000 distinct ids.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the functions.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Add email matching and trip ids"`

### Task 3: Trip-scoped expense store

**Files:**

- Modify: `src/lib/server/store.ts` (rewrite: `createSqlExpenseStore`; delete the file store and
  `createNeonStore`)
- Replace: `src/lib/server/neon-store.test.ts` with `src/lib/server/expense-store.test.ts`
  (PGlite)

**Interfaces:**

- Produces:
  - `interface ExpenseStore { list(tripId): Promise<Expense[]>; create(tripId, input, id?): Promise<Expense>; update(tripId, id, input): Promise<Expense>; remove(tripId, id): Promise<void> }`
  - `createSqlExpenseStore(sql: SqlTag): ExpenseStore`
  - `ExpenseNotFoundError` (kept)
- **Scoping:** every statement filters by `trip_id`. On a create with an id that already exists:
  - if that id is in the **same** trip, return the stored row (an idempotent retry)
  - if it is in **another** trip, throw `ExpenseNotFoundError`, which never reveals the other row

- [ ] **Step 1: Write the tests.** Set up two trips inserted directly. Then:
  - it lists only its own trip's expenses
  - update and remove in the wrong trip throw `ExpenseNotFoundError`
  - a retried create with the same id returns one row
  - `it('never returns another trip's expense for a colliding id')`
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the store.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Scope the expense store to one trip"`

### Task 4: Trip store and members

**Files:**

- Create: `src/lib/server/trip-store.ts`, `src/lib/server/trip-store.test.ts`

**Interfaces:**

- Produces:
  - `type Role = 'owner' | 'member'`
  - `interface TripRecord { id: string; status: 'active' | 'archived'; trip: Trip; updatedAt: string; role: Role; personId: string | null }`
  - `interface TripSummary { id; name; status; role; firstDay; lastDay; updatedAt }`
  - `interface Member { email; userId: string | null; role: Role; personId: string | null }`
  - `class StaleTripError`, `class LastOwnerError`, `class ArchivedTripError` (all extend
    `Error`)
- Produces `createTripStore(sql): TripStore` with these methods:
  - `create(owner: { userId; email }, trip: Trip, personId: string | null): Promise<TripRecord>`.
    One statement, with the trip and its owner row inserted via a CTE.
  - `getForUser(tripId, userId): Promise<TripRecord | null>`
  - `listForUser(userId): Promise<TripSummary[]>`. Newest `updatedAt` first.
  - `updateConfig(tripId, trip: Trip, expectedUpdatedAt: string): Promise<TripRecord['updatedAt']>`.
    Throws `StaleTripError` when the trip changed since load, and `ArchivedTripError` when it is
    archived.
  - `setStatus(tripId, status): Promise<void>`
  - `remove(tripId): Promise<void>`
  - `listMembers(tripId): Promise<Member[]>`
  - `addMember(tripId, email, personId): Promise<void>`. Stores `normalizeEmail(email)` and
    upserts.
  - `removeMember(tripId, email): Promise<void>`. Throws `LastOwnerError` when removing the owner.
  - `claimInvites(userId, email, emailVerified: boolean): Promise<number>`. Fills `user_id` where
    `email = normalizeEmail(email)`, only when verified.

- [ ] **Step 1: Write the tests.**
  - Create a trip, then:
    - `getForUser` as owner returns role `owner`
    - another user gets `null`
    - `listForUser` lists only own trips
  - `updateConfig` with a stale `updatedAt` throws `StaleTripError`.
  - `updateConfig` on an archived trip throws `ArchivedTripError`.
  - The invite flow:
    - `addMember(t, 'J.Doe+x@gmail.com', 'ravi')`
    - `claimInvites('u2', 'jdoe@googlemail.com', false)` returns `0`
    - claiming again with `true` returns `1`
    - `getForUser(t, 'u2')` gives role `member` and `personId: 'ravi'`
  - `removeMember` on the owner throws `LastOwnerError`.
  - `remove` cascades the trip's expenses.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the store.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Add trip store with members and invites"`

### Task 5: Session boundary, access check and trip-scoped API

**Files:**

- Create: `src/lib/server/session.ts`, `src/lib/server/access.ts`,
  `src/lib/server/trip-routes.ts`, `src/lib/server/trip-routes.test.ts`
- Create the route files, each re-exporting factory handlers with production defaults:
  - `src/app/api/trips/route.ts` (GET list, POST create)
  - `src/app/api/trips/[tripId]/route.ts` (GET, PUT config, PATCH status, DELETE)
  - `src/app/api/trips/[tripId]/members/route.ts` (GET, POST, DELETE)
  - `src/app/api/trips/[tripId]/expenses/route.ts` and `.../expenses/[id]/route.ts`
- Delete: `src/app/api/expenses/**`, `src/lib/server/active-trip.ts`, `src/lib/server/api.test.ts`
- Modify: `src/lib/server/http.ts` (errors to HTTP: `StaleTripError` 409, `ArchivedTripError`
  409, `LastOwnerError` 409, `ExpenseNotFoundError` 404)

**Interfaces:**

- Produces:
  - `interface SessionUser { id: string; email: string; emailVerified: boolean; name: string }`
  - `getSessionUser(): Promise<SessionUser | null>`. It does three things:
    1. calls Better Auth `auth.api.getSession({ headers: await headers() })`
    2. calls `claimInvites` once per session (memoised by session id)
    3. in non-production only, when `DEV_AUTH_EMAIL` is set, returns a fixed dev user with that
       email and `emailVerified: true`, for local runs before credentials exist
- Produces, in `access.ts`:
  - `requireTripAccess(deps, tripId, need: Role): Promise<Result<{ user; record: TripRecord }, NextResponse>>`
  - It gives 401 when signed out, 404 when the user isn't a member, and 404 when `need` is
    `'owner'` and the user is a member (no leak).
- Produces `makeTripRoutes(deps: { getUser: () => Promise<SessionUser | null>; trips: TripStore; expenses: ExpenseStore })`,
  which returns every handler above.
- Request bodies:
  - **Create:** `{ trip: Trip, personId: string | null }`, validated by `tripSchema`.
  - **PUT:** `{ trip, updatedAt }`.
  - **PATCH:** `{ status }`, owner only.
  - **Members POST:** `{ email, personId }` (owner only); **DELETE** is `?email=`.
- Expense bodies are validated with `makeExpenseInputSchema(record.trip)`. Expense writes on an
  archived trip return 409.

- [ ] **Step 1: Write `trip-routes.test.ts`** with PGlite stores and stub users `alice` and `bob`:
  - Alice creates a trip (201). Bob is then 404 on GET, PUT, PATCH and DELETE of the trip, on the
    members endpoints, and on list, create, update and delete of its expenses.
  - Bob's `GET /api/trips` doesn't list it.
  - Signed out returns 401 everywhere.
  - Alice invites Bob's email. After `claimInvites`, Bob can read and add expenses, but PATCH and
    DELETE of the trip, and member changes, are 404 for him.
  - Archived trip: GET works; expense POST, PUT and DELETE and trip PUT return 409.
  - A stale PUT returns 409. An expense with a wallet not in the trip returns 422 with
    `issues.paidFrom`.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement the change.** Better Auth options live in `src/lib/server/auth.ts`:
  - `betterAuth({ database: { dialect: new PostgresDialect({ pool: new Pool({ connectionString }) }), type: 'postgres' }, socialProviders: { google: { clientId, clientSecret } }, session: { expiresIn: 60*60*24*30, updateAge: 60*60*24 }, plugins: [nextCookies()] })`
  - The client is created lazily, only when the env vars exist.
  - `src/app/api/auth/[...all]/route.ts` uses `toNextJsHandler`.
- [ ] **Step 4: Run it.** Expected: PASS. Then run the full green check.
- [ ] **Step 5: Commit.** `git commit -m "Serve trips and expenses per signed-in member"`

### Task 6: Sign-in page, proxy, trip page and home redirect

**Files:**

- Create:
  - `src/app/login/page.tsx` (a "Continue with Google" button using Better Auth's
    `createAuthClient().signIn.social({ provider: 'google', callbackURL: '/' })`; it shows a setup
    note when the auth env is missing)
  - `src/lib/auth-client.ts`
  - `src/proxy.ts`: redirects page requests to `/login` when there is no Better Auth session cookie
    and no `DEV_AUTH_EMAIL`. It skips `/login`, `/api/**`, `/_next/**`, icons, the manifest and
    `sw.js`.
  - `src/app/t/[tripId]/page.tsx`: server component. It calls `getSessionUser` and
    `getForUser`, renders `notFound()` for non-members, and renders
    `<TripProvider trip tripId role personId status><TripApp /></TripProvider>`.
- Modify:
  - `src/app/page.tsx`: signed in, it redirects to the most recently updated active trip,
    otherwise to `/new`. `/new` itself is a Plan 3 placeholder page with "Coming next: upload".
  - `src/app/layout.tsx` and `src/app/manifest.ts`: the generic name "Trip Spends" (no active
    trip any more).

**Interfaces:**

- `TripProvider` gains `tripId: string`, `role: Role`, `personId: string | null` and
  `status: 'active' | 'archived'`. `useTripMeta()` returns those four.
- Unchanged: `useTrip()`.

- [ ] **Step 1: Write the tests.**
  - In `src/proxy.test.ts`:
    - `proxy(new NextRequest('http://x/t/abc'))` without a cookie redirects to `/login`.
    - With the cookie it passes.
    - `/login` and `/api/trips` always pass.
  - In `trip-context` tests: `useTripMeta()` returns the provided values.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the change.** Read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`
      first.
- [ ] **Step 4: Run the tests and the full green check.** Then `npm run build`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Add sign-in, proxy and per-trip pages"`

### Task 7: Client data scoped by user and trip

**Files:**

- Modify: `src/hooks/use-expenses.ts`, `src/lib/outbox.ts`, `src/lib/outbox.test.ts`,
  `src/hooks/use-logger.ts`, `src/components/trip/trip-app.tsx`,
  `src/components/trip/trip-app.test.tsx`, `public/sw.js`
- Create: `src/lib/local-data.ts`, `src/lib/local-data.test.ts`

**Interfaces:**

- Produces, in `local-data.ts`:
  - `localKeys(userId, tripId): { outbox: string; list: string; logger: string }`. The prefixes
    are `outbox:`, `expenses:` and `logger:`, followed by `${userId}:${tripId}`.
  - `clearUserData(storage, userId): number`. Removes every key containing `:${userId}:`, and
    returns how many.
- `useExpenses(tripId, userId)` uses `/api/trips/${tripId}/expenses` and the keys above.
- `useLogger`:
  - When `personId` (from `useTripMeta`) is set, the logger is that person and no picker shows.
  - Otherwise the picker shows as today, stored under `localKeys(...).logger`, and split only on
    the first `:` (this fixes the Plan 1 deferred minor).
- The service worker caches `/t/*` pages network-first, like `/`.
- A **Sign out** item in the header: `authClient.signOut()`, then `clearUserData(localStorage, userId)`,
  then go to `/login`.

- [ ] **Step 1: Write the tests.**
  - In `local-data.test.ts`, `clearUserData` removes only the matching user's keys.
  - In `outbox.test.ts`, existing tests pass with the key parameter.
  - In `trip-app.test.tsx`:
    - fetch is called with `/api/trips/t1/expenses`
    - with `personId: 'asha'` the "Whose phone is this?" picker never renders
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the change.**
- [ ] **Step 4: Run the full green check and `npm run build`.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Scope offline data to user and trip"`
