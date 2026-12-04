# Public usage, Plan 1 of 5: the trip as data — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The app loads its trip from a validated JSON document instead of TypeScript constants,
and looks and behaves as it does today.

**Architecture:**

- **One document:** a Zod `tripSchema` describes a whole trip.
- **Pure functions:** every `lib/` function takes `trip: Trip` as its first argument.
- **Components:** they read the trip from a `TripProvider` React context.
- **Two fixtures:**
  - `examples/thailand-2026.json`, generated from today's constants, keeps every existing test
    meaningful.
  - `examples/sample-three-zones.json`, a different trip, proves the code is generic.
- **No change yet to:** the database, the API shape or auth.

**Tech Stack:** Next.js 16.4.6 (App Router), React 19.3, Zod 4.6, Vitest, TypeScript strict;
new dev dependencies `tsx`, `jsdom`, `@testing-library/react` (all free).

**Spec:** [`docs/superpowers/specs/2026-12-02-public-usage-design.md`](../specs/2026-12-02-public-usage-design.md)
(section 5.1, build stage 1), which builds on `docs/future-scope.md` section 3.

**The whole build (one plan per stage, each written when the previous one is done):**

1. **The trip as data** (this plan)
2. **Database and Google sign-in:**
   - migrations and Better Auth
   - `trips`, `trip_members` and `trip_id`
   - `requireTripAccess`
   - per-user and per-trip offline keys
   - isolation tests
3. **Trip lifecycle:**
   - the `/`, `/t/[tripId]` and settings pages
   - members and invites
   - the blank-form review UI
   - Start a new trip, archive, delete
4. **Free import:** draft schema, copy prompt and fix-up prompt, paste parser, normaliser
5. **Handover:** the Thailand migration script, env docs, README and future-scope updates

## Global Constraints

- **Branch:** work on `public-usage` only. Never commit to, push or deploy `main`.
- **Zero cost:** no paid services or APIs; dev dependencies must be free and open source.
- **Read the docs first:** read `node_modules/next/dist/docs/` before touching routing, layouts or
  server components (this Next.js has breaking changes).
- **TypeScript:**
  - strict, with no `any`
  - named exports
  - `catch (error: unknown)`
  - Prettier style (2 spaces, single quotes, no semicolons)
  - 100-character lines
- **Keep today's ids:** the Thailand fixture keeps them exactly:
  - people `asha` and `ravi`
  - wallets `asha`, `ravi`, `reserve` and `card`
  - categories `food`, `transport`, `stay`, `activities`, `shopping`, `data`, `misc`
  - currencies `THB`, `USD`, `INR`
- **Keep today's values:** the Thailand fixture uses today's exchange rates (THB 2.85, USD 94.55,
  INR 1), budget (17,000–20,000 THB), flights (TV 101 and TV 102 times), days and stays.
- **What "green" means at each task:**
  - Task 1 ends with `npm run lint && npm run typecheck && npm test` all passing.
  - Tasks 2–8 are one refactor split into reviewable steps. Each changes `lib/` signatures that
    other modules still call the old way, so each must pass **its own test files** and nothing
    more.
  - From the end of Task 9 onward, the full `npm run lint && npm run typecheck && npm test` must
    pass again and stay passing.
- **Commits:** imperative titles under 50 characters, ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **An expense logged exactly at a landing instant, or mid-flight,** must land on the same day
   and clock as today: still the departure zone until `arriveAt`, then the arrival zone. _Test in
   Task 3._
2. **A trip in a daylight-saving zone** (e.g. `Europe/London` around 29 Mar 2026): `zonedIso` must
   give the right instant on both sides of the change. Today's code throws for any zone that isn't
   Kolkata or Bangkok. _Test in Task 2._
3. **Stored expenses whose category, wallet or person id is no longer in the trip** must still
   render, with the raw id as the label, instead of crashing. Today `categoryById` throws. _Test
   in Task 5._
4. **A trip whose home currency is its only currency** (a domestic trip: INR only, one person, no
   cash wallet) must render the summary without dividing by zero or showing a cash meter with
   nothing in it. _Test in Task 6, render check in Task 9._
5. **A trip with no flights** (`legs: []`): the whole trip is on home time, and Next up and Stay
   still work. _Test in Task 3._

---

### Task 1: Trip schema, fixtures and the export script

**Files:**

- Create: `src/lib/trip/schema.ts`, `src/lib/trip/schema.test.ts`
- Create: `scripts/legacy-thailand/` (copies of today's `src/lib/itinerary.ts`, `stays.ts`,
  `trip-config.ts`, `dates.ts`, rewritten to relative imports) and
  `scripts/export-thailand-trip.ts`
- Create: `examples/thailand-2026.json` (generated), `examples/sample-three-zones.json`
  (hand-written)
- Create: `test/trips.ts`
- Modify: `package.json` (dev deps `tsx`; script `"trip:export-thailand": "tsx scripts/export-thailand-trip.ts"`),
  `vitest.config.mts` (`include` also `scripts/**/*.test.ts`)

**Interfaces:**

- Produces, in `src/lib/trip/schema.ts`:
  - `tripSchema` (Zod) and `type Trip = z.infer<typeof tripSchema>`
  - plus `type TripDay`, `PlanItem`, `Stay`, `Leg`, `Wallet`, `Person`, `Category`, `TripCurrency`,
    each the element type of the matching array
- Field list (the only shape later tasks may rely on):
  - `schemaVersion: 1`
  - `name: string` (Thailand: `'Thailand trip'`)
  - `homeTimeZone` (IANA) and `homeCurrency` (ISO 4217)
  - `zoneNames: Record<string, string>`: the friendly name for each zone. Thailand:
    `{ 'Asia/Kolkata': 'India', 'Asia/Bangkok': 'Thai' }`.
  - `people: { id, name }[]` (at least one)
  - `currencies: { code, rateToHome, entry: boolean }[]`. Must include `homeCurrency` with
    `rateToHome: 1`.
  - `wallets: { id, label, shortLabel, currency, entryCurrency?, opening: number | null, owner: string | null, note? }[]`.
    Thailand's card: `currency: 'INR'`, `entryCurrency: 'THB'`, with today's Travel card tip as `note`.
  - `categories: { id, label, slot }[]`
  - `legs: { kind: 'flight'|'train'|'bus'|'ferry'|'other', label, from, to, departAt, departZone, arriveAt, arriveZone, note? }[]`.
    `departAt` and `arriveAt` are ISO strings with an offset.
  - `days: { date, title, place, timeZone, items: { label, at, text, timeZone? }[] }[]` (at least
    one)
  - `stays` (today's `Stay` shape)
  - `budget?: { low, high, currency }`
  - `countryCodes: string[]`
- Rules enforced with `superRefine`:
  - ids are unique within each list
  - every referenced person, currency and zone exists
  - IANA zones are valid (`Intl.supportedValuesOf('timeZone')`, plus `'UTC'`)
  - `days[].date` values are strictly increasing
  - each stay night is a trip day
  - `at` is between 0 and 1439
- Produces, in `test/trips.ts`: `thailandTrip: Trip` and `threeZoneTrip: Trip` (both parsed with
  `tripSchema.parse`).

- [ ] **Step 1: Write failing tests in `src/lib/trip/schema.test.ts`**
  - `it('parses the Thailand fixture with today's ids')`:
    - `thailandTrip.people.map(p => p.id)` equals `['asha','ravi']`
    - the wallet ids equal `['asha','ravi','reserve','card']`
    - `currencies` THB has `rateToHome` 2.85
    - `legs` has 2 entries, labels `'TV 101'` and `'TV 102'`
    - `days[0].date` is `'2026-11-22'` and the last is `'2026-12-02'`
    - `budget` equals `{ low: 17000, high: 20000, currency: 'THB' }`
  - `it('parses the three-zone sample')`: 3 distinct day zones, 1 person, `homeCurrency` not
    `'INR'`.
  - `it('rejects a wallet owned by an unknown person')`, `it('rejects duplicate category ids')`,
    `it('rejects an unknown time zone')`, `it('rejects days out of order')`: each
    `tripSchema.safeParse(...)` gives `success: false`.
  - `it('never contains the booking PNR')`: `JSON.stringify(thailandTrip)` does not contain
    `'(booking reference)'`.
- [ ] **Step 2: Run it.** `npx vitest run src/lib/trip/schema.test.ts`. Expected: FAIL (missing
      modules).
- [ ] **Step 3: Copy the legacy constants and write the export script.**
  - Copy today's four files into `scripts/legacy-thailand/` with relative imports, and add a header
    comment: _"At merge time refresh these from main: `git show main:src/lib/itinerary.ts > scripts/legacy-thailand/itinerary.ts` (same for stays.ts), then `npm run trip:export-thailand`."_
  - `scripts/export-thailand-trip.ts` maps the constants onto the schema, validates with
    `tripSchema.parse`, and writes pretty JSON (2-space indent, trailing newline).
  - The two legs are:
    - TV 101: `2026-11-23T02:55:00+05:30` (Asia/Kolkata) → `2026-11-23T07:00:00+07:00` (Asia/Bangkok),
      `from: 'Kolkata (CCU)'`, `to: 'Suvarnabhumi (BKK)'`, `note: 'Delayed from 00:50'`
    - TV 102: `2026-12-02T22:30:00+07:00` → `2026-12-02T23:50:00+05:30`,
      `to: 'Kolkata (CCU) T2'`
  - Use `countryCodes: ['TH']`.
- [ ] **Step 4: Write `src/lib/trip/schema.ts`, generate the Thailand fixture
      (`npm run trip:export-thailand`), and hand-write `examples/sample-three-zones.json`.**
  - The trip: 4 days, `Europe/London` → `Europe/Paris` → `Asia/Dubai`, home `Europe/London`, home
    currency `GBP`, currencies GBP/EUR/AED, 1 person, 1 cash wallet in EUR plus 1 card.
  - Include 2 legs and 3 stays, and one day starting on **29 Mar 2026** (the UK clock change).
- [ ] **Step 5: Run the tests.** `npx vitest run src/lib/trip/schema.test.ts`. Expected: PASS.
- [ ] **Step 6: Commit.** `git add -A && git commit -m "Add trip schema and trip fixtures"`

### Task 2: Time zones for any IANA zone

**Files:**

- Modify: `src/lib/dates.ts`, `src/lib/dates.test.ts`

**Interfaces:**

- Produces:
  - `zonedIso(dateKey: string, time: string, timeZone: string): string`. `timeZone` is now
    **required**, and it works for any IANA zone.
  - `dateKeyIn(instant, timeZone: string)` and `timeIn(instant, timeZone: string)`, with no default
    zone
  - `zoneOffsetMinutes(instant: Date, timeZone: string): number`
- Unchanged: `minutesToTime`, `formatDayLabel`, `formatCountdown`.
- `zonedIso` algorithm (not determined by its tests alone):
  1. `guess = Date.UTC(date + time)`
  2. `t1 = guess - offset(guess)`
  3. `t2 = guess - offset(t1)`
  4. Return `t2`.

  For a time that doesn't exist (inside a spring-forward gap), return the instant just after the
  gap. `offset(x)` comes from `Intl.DateTimeFormat(..., { timeZone, timeZoneName: 'longOffset' })`
  parts.

- [ ] **Step 1: Write the failing tests.**
  - `zonedIso('2026-11-23','07:00','Asia/Bangkok')` is `'2026-11-23T00:00:00.000Z'`
  - `zonedIso('2026-11-23','02:55','Asia/Kolkata')` is `'2026-11-22T21:25:00.000Z'`
  - `zonedIso('2026-03-29','00:30','Europe/London')` is `'2026-03-29T00:30:00.000Z'`
  - `zonedIso('2026-03-29','03:00','Europe/London')` is `'2026-03-29T02:00:00.000Z'`
  - `zonedIso('2026-03-29','01:30','Europe/London')` (in the gap) is `'2026-03-29T01:00:00.000Z'`
  - `zoneOffsetMinutes(new Date('2026-07-01T00:00:00Z'),'Europe/London')` is `60`
- [ ] **Step 2: Run them.** `npx vitest run src/lib/dates.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the change in `src/lib/dates.ts`**, deleting the `OFFSETS` map and the
      `TRIP_TIME_ZONE` import. Callers in other modules are fixed by Tasks 3–9.
- [ ] **Step 4: Run them.** `npx vitest run src/lib/dates.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "Support any IANA time zone in date helpers"`

### Task 3: Itinerary functions take the trip

**Files:**

- Modify: `src/lib/itinerary.ts` (delete the `ITINERARY` constant, `TRIP_DATES`, `FIRST_DAY`,
  `LAST_DAY`, `LANDED_IN_*`), `src/lib/itinerary.test.ts`

**Interfaces:**

- Consumes: `Trip`, `TripDay`, `PlanItem`, `Leg` (Task 1); `zonedIso`, `minutesToTime` (Task 2).
- Produces:
  - `tripDates(trip): string[]`, `firstDay(trip): string`, `lastDay(trip): string`
  - `dayByDate(trip, date): TripDay | undefined`
  - `itemInstant(day: TripDay, item: PlanItem): Date` (unchanged signature)
  - `currentItemIndex(day: TripDay, now: Date): number` (unchanged)
  - `nextItem(trip, now: Date): UpcomingItem | null`
  - `zoneAt(trip, instant: Date | string): string`. Home zone until the first leg's `arriveAt`.
    After that, the `arriveZone` of the latest leg whose `arriveAt <= instant`.
  - `resolveLocalTime(trip, date, time): { iso: string; zone: string }`. It tries the zones of
    `legs[].arriveZone` (first appearance order, home zone excluded), then the home zone, and
    returns the first zone where `zoneAt(trip, iso) === zone`. The fallback is the day's zone.
  - `defaultDay(trip, todayKey): string`
  - `zoneLabel(trip, zone): string`. `trip.zoneNames[zone]` if present, else the short zone name
    from `Intl` (e.g. `'GMT+1'`).

- [ ] **Step 1: Port the existing tests to the new signatures.**
  - Every existing test in `itinerary.test.ts` passes `thailandTrip` and keeps its exact
    expectations, including the landing at 23:50 on 2 Dec and the 22:30 departure.
  - Add `it('switches zones at each landing in a three-zone trip')` using `threeZoneTrip`: one
    instant before, at and after each `arriveAt`.
  - Add `it('stays on home time for a trip with no legs')`: `zoneAt({ ...threeZoneTrip, legs: [] }, anyInstant)`
    is `'Europe/London'`.
  - Add `it('labels zones by name')`: `zoneLabel(thailandTrip,'Asia/Kolkata')` is `'India'`.
- [ ] **Step 2: Run them.** `npx vitest run src/lib/itinerary.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the signatures above in `src/lib/itinerary.ts`.**
- [ ] **Step 4: Run them.** `npx vitest run src/lib/itinerary.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "Thread the trip through itinerary helpers"`

### Task 4: Stays and overnight legs

**Files:**

- Modify: `src/lib/stays.ts` (delete `STAYS`; keep only functions), `src/lib/stays.test.ts`

**Interfaces:**

- Produces:
  - `stayForNight(trip, date): Stay | undefined`
  - `stayCheckingOut(trip, date): Stay | undefined`
  - `mapsUrl(stay): string` (unchanged)
  - `overnightLeg(trip, date): Leg | undefined`. A leg is overnight for a date when its
    `[departAt, arriveAt]` overlaps that night, meaning 22:00 on `date` to 06:00 the next day in
    that day's zone, **and** `stayForNight` is undefined.

- [ ] **Step 1: Port the existing tests and add new ones.**
  - Existing tests take `thailandTrip`.
  - Add: `overnightLeg(thailandTrip,'2026-11-22')?.label` is `'TV 101'`.
  - Add: `overnightLeg(thailandTrip,'2026-11-24')` is undefined.
  - Add: `overnightLeg(thailandTrip,'2026-12-02')?.label` is `'TV 102'`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the change.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "Thread the trip through stay helpers"`

### Task 5: Money, labels and the expense schema

**Files:**

- Modify: `src/lib/money.ts`, `src/lib/money.test.ts`, `src/lib/expense.ts`,
  `src/lib/expense.test.ts`, `src/lib/trip-config.ts`
- Create: `src/lib/trip/lookup.ts`, `src/lib/trip/lookup.test.ts`

**Interfaces:**

- Produces, in `money.ts`:
  - `rateToHome(trip, code): number`. Throws `UnknownCurrencyError` (a custom `Error`) for codes
    not in the trip.
  - `convert(trip, amount, from, to): number`
  - `toHome(trip, amount, from): number`
  - `expenseHome(trip, e): number`
  - `mainCurrency(trip): string`, the first currency with `entry: true`
  - `expenseMain(trip, e): number`
  - `currencySymbol(code): string`. Uses `Intl.NumberFormat('en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' })`;
    `'THB'` gives `'฿'` and `'INR'` gives `'₹'`.
  - `formatMoney(amount, code, opts?)`: same output as today for THB, INR and USD
  - `formatHome(trip, amount)`
- Produces, in `expense.ts`:
  - `makeExpenseInputSchema(trip)`, whose enums come from the trip's entry currencies, category
    ids, wallet ids and person ids
  - `makeCreateExpenseSchema(trip)`
  - `type ExpenseInput` and `Expense`, whose `currency`, `category`, `paidFrom` and `loggedBy` are
    `string`
- Produces, in `trip/lookup.ts`:
  - `personName(trip, id): string`
  - `categoryLabel(trip, id): string`
  - `categorySlot(trip, id): number`
  - `walletShortLabel(trip, id): string`
  - `walletEntryCurrency(trip, id): string`

  Each falls back to the raw id (slot `8`) when the id is unknown, and never throws.

- `trip-config.ts` keeps only `CATEGORY_DEFAULTS` (today's 7 categories, which the normaliser
  reuses in Plan 4). Delete the rest of that file's exports once Tasks 5–9 no longer use them.

- [ ] **Step 1: Port the existing money and expense tests, and add new tests.**
  - Existing tests take `thailandTrip`, with the same expected strings.
  - `formatMoney(1250,'THB')` is `'฿1,250'`.
  - `convert(thailandTrip,1,'USD','THB')` is about 33.175 (`toBeCloseTo(33.175, 3)`).
  - `makeExpenseInputSchema(thailandTrip).safeParse({...valid, paidFrom:'reserve'}).success` is
    true.
  - With `threeZoneTrip`, `currency:'THB'` fails.
  - In `lookup.test.ts`: `categoryLabel(thailandTrip,'gone')` is `'gone'`, and
    `personName(thailandTrip,'asha')` is `'Asha'`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the changes.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "Make money and expense validation trip-aware"`

### Task 6: Stats take the trip

**Files:**

- Modify: `src/lib/stats.ts`, `src/lib/stats.test.ts`

**Interfaces:**

- Produces:
  - `expenseDay(trip, e): string`
  - `sortNewestFirst(es)` (unchanged)
  - `totals(trip, es): { home: number; main: number; count: number }` (renamed from `inr`/`thb`)
  - `byCategory(trip, es): { category: string; home: number; count: number }[]`
  - `byDay(trip, es): ({ date: string; total: number } & Record<string, number>)[]`
  - `walletBalances(trip, es)`. Its `spentInr` is renamed `spentHome`.
  - `byPerson(trip, es)`. Its `paidInr` is renamed `paidHome`.
  - `cashSpentMain(trip, es): number`. This is the spend from wallets with `opening !== null`,
    converted to `mainCurrency(trip)`. It replaces the literal-id filter in
    `summary-view.tsx:87`.

- [ ] **Step 1: Port the existing tests and add new ones.**
  - Existing tests take `thailandTrip`, with the same numbers, including
    `byDay(...).length === 11` and the clamps to 22 Nov and 2 Dec.
  - Add `it('handles a home-currency-only trip')`. Use a trip derived from `threeZoneTrip` with
    `currencies` set to the GBP home currency only, no wallet with an `opening`, and one expense.
    Then:
    - `cashSpentMain` is `0`
    - `walletBalances` gives `remaining: null` for every wallet
    - no `NaN` anywhere in `totals`
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the changes.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "Thread the trip through stats"`

### Task 7: Nearby country packs

**Files:**

- Create: `src/lib/nearby/packs.ts` (with `th` and `generic` packs), `src/lib/nearby/packs.test.ts`
- Modify: `src/lib/nearby.ts` (keep `mapsSearchUrl` and `walkingDirectionsUrl`; move
  `SEVEN_ELEVEN`, `FOOD`, `ESSENTIALS`, `EXTRAS` and `EMERGENCY_NUMBERS` into the `th` pack),
  `src/lib/nearby.test.ts`

**Interfaces:**

- Produces:
  - `interface NearbyPack { highlight?: NearbySearch; food: readonly NearbySearch[]; essentials: readonly NearbySearch[]; extras: readonly NearbySearch[]; emergencyNumbers: readonly { label: string; number: string }[] }`
  - `nearbyPackFor(countryCodes: readonly string[]): NearbyPack`. It returns the first matching
    country pack, else `generic`.
- The `generic` pack:
  - **No `highlight`.**
  - **Food:** "Restaurants", "Street food", "Cafés".
  - **Essentials:** ATM, currency exchange, pharmacy, toilet and hospital, with no country tips.
  - **Extras:** "Things to see".
  - **Emergency numbers:** `[{ label: 'Emergency (most countries)', number: '112' }]`.

- [ ] **Step 1: Write the tests.**
  - `nearbyPackFor(['TH']).highlight?.id` is `'seven-eleven'`.
  - `nearbyPackFor(['FR']).emergencyNumbers[0].number` is `'112'`.
  - `nearbyPackFor([])` returns `generic`.
  - Keep the existing URL tests.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the change.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "Split Nearby into country packs"`

### Task 8: TripProvider, the API's trip, and the server load

**Files:**

- Create: `src/components/trip/trip-context.tsx`
- Create: `src/lib/server/active-trip.ts`
- Modify: `src/app/page.tsx`, `src/lib/server/http.ts`, `src/lib/server/api.test.ts`,
  `src/app/layout.tsx`, `src/app/manifest.ts`

**Interfaces:**

- Produces:
  - `TripProvider({ trip, children })` and `useTrip(): Trip`. `useTrip` throws a custom
    `MissingTripError` outside the provider.
  - `getActiveTrip(): Trip`, which parses `examples/thailand-2026.json` with `tripSchema` once and
    caches it (Plan 2 replaces this with a database lookup)
  - `parseExpenseInput(request, trip)` and `parseCreateExpenseInput(request, trip)`, which
    validate with `makeExpenseInputSchema(trip)` / `makeCreateExpenseSchema(trip)`
- Wiring:
  - The route handlers pass `getActiveTrip()`.
  - `page.tsx` renders `<TripProvider trip={getActiveTrip()}><TripApp /></TripProvider>`.
  - `layout.tsx` and `manifest.ts` build their title and description from `getActiveTrip().name`
    and the first and last day.

- [ ] **Step 1: Extend `api.test.ts`.**
  - The existing API tests still pass.
  - Add: a POST with `paidFrom: 'nobody'` returns 422.
- [ ] **Step 2: Run them.** `npx vitest run src/lib/server`. Expected: the new test FAILs.
- [ ] **Step 3: Implement the change.**
- [ ] **Step 4: Run them.** `npx vitest run src/lib/server`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -am "Serve the trip from a validated document"`

### Task 9: Components read the trip

**Files:**

- Modify:
  - `src/components/trip/`: `trip-app.tsx`, `day-strip.tsx`, `day-view.tsx`, `next-up-card.tsx`,
    `stay-card.tsx`, `expense-sheet.tsx`, `expense-row.tsx`, `summary-view.tsx`,
    `category-donut.tsx`, `category-icon.tsx`, `logger-picker.tsx`, `all-expenses-view.tsx`,
    `nearby-view.tsx`
  - `src/hooks/use-logger.ts`
- Rename: `india-clock.tsx` to `home-clock.tsx` (`HomeClock`)
- Create: `src/components/trip/trip-app.test.tsx`
- Modify: `vitest.config.mts` (include `src/**/*.test.tsx`; use jsdom for `*.test.tsx` via
  `environmentMatchGlobs` or a per-file `// @vitest-environment jsdom`), `package.json` (dev deps
  `jsdom`, `@testing-library/react`)

**Interfaces:**

- Consumes: everything from Tasks 3–8. Every component calls `useTrip()` and passes `trip` into
  the `lib/` functions.
- Decisions the implementer must follow:
  - **Header:** the title is `trip.name`. `HomeClock` shows `${zoneLabel(trip, trip.homeTimeZone)} ${time}`
    only while `zoneAt(trip, now) !== trip.homeTimeZone` (today: always shown in Thailand, as
    before).
  - **Zone labels:** "India time" and "Thai time" become `${zoneLabel(trip, zone)} time`.
  - **Expense sheet:**
    - The default currency for a wallet is `walletEntryCurrency(trip, walletId)`.
    - The currency options are the trip's `entry` currencies.
    - The rates line lists each entry currency as `₹2.85 per ฿`, built from `currencySymbol`.
    - Show the wallet `note` as the tip, in place of the hard-coded Travel card text.
    - The placeholder becomes `"Lunch, ferry tickets…"`.
  - **Summary:**
    - The headline is "Spent so far".
    - The cash line uses `cashSpentMain(trip, es)` and `trip.budget`. Hide the budget sentence and
      meter when `trip.budget` is absent or the trip has no wallet with an `opening`.
    - "Who paid" reads `trip.people`.
  - **Stay card:** delete `OVERNIGHT_FLIGHT_DATE`. When `overnightLeg(trip, date)` exists, render
    "Overnight {kind}, {label}" and "{from} {departure time} {zone label} time → {to} {arrival time} {zone label} time", plus `note`.
  - **Nearby:**
    - Use `nearbyPackFor(trip.countryCodes)`.
    - The offline-maps hint lists the distinct `trip.days[].place` values.
    - Hide the highlight card when the pack has none.
  - **`use-logger`:** validate the stored id against the ids `useTrip()` returns, instead of
    `PERSON_IDS`.
  - **`trip-app.tsx:65`:** replace the `'2026-11-22'` fallback with `firstDay(trip)`.

- [ ] **Step 1: Write `trip-app.test.tsx`.**
  - `it('renders the Thailand trip as today')`: render `<TripProvider trip={thailandTrip}><TripApp /></TripProvider>`
    with SWR fetch mocked to `{ expenses: [] }` and the system time set to
    `2026-11-24T09:00:00+07:00`. Expect:
    - the heading "Thailand trip"
    - the text "India" (home clock)
    - a plan item containing "Bali Hai"
  - `it('renders a different trip')`: use `threeZoneTrip` at its second day's 10:00 local. Expect:
    - its `name`
    - none of "India", "baht", "Thai", "Travel card"
    - the summary tab opens without errors (`fireEvent.click` on "Summary")
- [ ] **Step 2: Run it.** `npx vitest run src/components`. Expected: FAIL.
- [ ] **Step 3: Implement the decisions above.**
- [ ] **Step 4: Run it, then the full checks.** `npx vitest run src/components`, then
      `npm run lint && npm run typecheck && npm test`. Expected: all pass.
- [ ] **Step 5: Run the app and compare.** `npm run dev`, then open `/` at phone width. Check that
      the Day plan, Expenses, Summary and Nearby tabs match `main` for 24 Nov and 2 Dec. There is one
      intended difference: 2 Dec now also shows "Overnight flight, TV 102".
- [ ] **Step 6: Commit.** `git commit -am "Read the trip from context in every component"`

### Task 10: Remove the constants and close out

**Files:**

- Modify: `src/lib/trip-config.ts` (only `CATEGORY_DEFAULTS` remains), `test/factories.ts`,
  `docs/future-scope.md` (mark Phase 1 done on this branch)
- Create: `src/lib/no-hardcoded-trip.test.ts`

**Interfaces:**

- Consumes: everything from Tasks 1–9.

- [ ] **Step 1: Write the test.** `it('has no trip-specific constants or copy left in src')`
      reads every file under `src/` except `*.test.*` and `src/lib/nearby/packs.ts`. It expects none
      of these patterns: `/ITINERARY|STAYS|PLANNED_CASH|LANDED_IN_|HOME_TIME_ZONE|TRIP_TIME_ZONE|INR_RATE|Travel card|Pattaya|India time|Thai time/`.
- [ ] **Step 2: Run it.** `npx vitest run src/lib/no-hardcoded-trip.test.ts`. Expected: FAIL
      until the leftovers are gone.
- [ ] **Step 3: Delete the leftovers.** Then point `test/factories.ts` defaults at
      `thailandTrip` ids.
- [ ] **Step 4: Run the full verification.** `npm run lint && npm run typecheck && npm test && npm run build`.
      Expected: all pass. The test count is at least the 79 before plus the new ones.
- [ ] **Step 5: Commit.** `git commit -am "Remove hard-coded trip constants"`
