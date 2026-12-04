# Public usage, Plan 3 of 5: trip lifecycle screens — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (the owner chose
> Native). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in person can create a trip from a blank form, edit it, invite companions,
see all their trips, start a new trip (archiving the old one), unarchive, and delete.

**Architecture:**

- **Shared editor:** one client-side `TripEditor` edits a `Trip` draft in sections (basics,
  travellers, money, days and plan, flights and other legs, stays). It validates with
  `tripSchema` and lists problems in plain words. `/new` (blank form now, the AI paste in Plan 4)
  and `/t/[id]/settings` both use it.
- **Server:** all writes go through the Plan 2 API (`/api/trips…`); no new endpoints.

**Tech Stack:** Next.js 16.4 (cacheComponents: request-dependent pages are a static shell plus
`<Suspense>`), React 19.3, Zod 4, shadcn/ui components already in `src/components/ui`, Vitest
with Testing Library (jsdom; mock `next/navigation`).

**Spec:** [`docs/superpowers/specs/2026-12-02-public-usage-design.md`](../specs/2026-12-02-public-usage-design.md)
(sections 5.4, 5.5 path B and the review step, 5.6, 5.9; build stage 3).

## Global Constraints

- **Branch:** work on `public-usage` only. No pushes, no database connections; tests use PGlite and
  fetch mocks.
- **Zero cost:** free tiers and open-source libraries only, no new paid services.
- **Mobile first:** works at 390 px wide with 44 px touch targets; follow the existing visual
  style (`surface`, `font-display`, dark theme).
- **TypeScript:**
  - strict, with no `any`
  - named exports (Next.js file conventions excepted)
  - `catch (error: unknown)`
  - 100-character lines
- **Copy:** short, plain sentences, with no "India" or "Thai" in generic code (the
  `no-hardcoded-trip` guard test applies).
- **Owner-only actions are hidden from members** in the UI, and are already refused by the API.
- **"Green" at the end of every task:** `npm run lint && npm run typecheck && npm test`.
- **Commits:** imperative titles under 50 characters, ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **The editor never sends an invalid trip:** "Create" and "Save" stay disabled while
   `tripSchema` fails, and each problem is listed by section and field. _Test in Task 2._
2. **Removing a traveller, wallet, currency or category that expenses use** shows the server's 409
   message instead of failing silently. _Test in Task 4._
3. **Two members edit at once:** the second save gets 409. The editor shows "Someone else changed
   this trip" with a Reload button, and keeps their draft visible. _Test in Task 4._
4. **"Start a new trip" on a trip you don't own** must not archive it for everyone. It only takes
   you to `/new`. _Test in Task 5._
5. **Deleting is irreversible:** it needs the trip's exact name typed in, and only the owner sees
   it. _Test in Task 5._

---

### Task 1: Blank trips and defaults

**Files:**

- Create: `src/lib/trip/defaults.ts`, `src/lib/trip/defaults.test.ts`

**Interfaces:**

- Produces:
  - `blankTrip(input: { name: string; homeTimeZone: string; homeCurrency: string; travellerName: string; startDate: string }): Trip`.
    The trip has:
    - one traveller (`id` slugged from the name)
    - the home currency (rate 1, loggable)
    - default wallets (below)
    - `CATEGORY_DEFAULTS`
    - one day on `startDate` (title "Day 1", place "", zone = home)
    - no legs or stays
    - `countryCodes` set to `[]`
  - `defaultWallets(trip: Pick<Trip, 'people' | 'currencies' | 'homeCurrency'>): Wallet[]`. One
    cash pot per traveller in the main loggable currency (`opening` null until the user sets
    one), plus a shared "Card" in the home currency whose `entryCurrency` is that main currency.
  - `slugId(label: string, taken: readonly string[]): string`. Lower-case and hyphenated, with
    `-2` or `-3` added on collision; `'x'` for an empty label.
- Note: `blankTrip` must parse with `tripSchema`, but `place: ''` is invalid (`min(1)`). Use
  place `'Home'` and title `'Day 1'`.

- [ ] **Step 1: Write the tests.**
  - `tripSchema.parse(blankTrip({ name: 'Goa', homeTimeZone: 'Asia/Kolkata', homeCurrency: 'INR', travellerName: 'Asha Rao', startDate: '2027-01-10' }))`
    succeeds.
  - The traveller id is `'asha-rao'`.
  - The wallets are `['asha-rao-cash', 'card']`.
  - `slugId('Asha Rao', ['asha-rao'])` is `'asha-rao-2'`.
  - `slugId('', [])` is `'x'`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the functions.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Add blank trip defaults"`

### Task 2: Trip editor

**Files:**

- Create: `src/lib/trip/problems.ts`, `src/lib/trip/problems.test.ts`
- Create: `src/components/editor/trip-editor.tsx`, plus the section components in
  `src/components/editor/` (`basics-section.tsx`, `people-section.tsx`, `money-section.tsx`,
  `days-section.tsx`, `legs-section.tsx`, `stays-section.tsx`, `field.tsx`)
- Create: `src/components/editor/trip-editor.test.tsx`

**Interfaces:**

- Produces, in `problems.ts`:
  - `tripProblems(draft: unknown): string[]`. Plain sentences from `tripSchema.safeParse` issues,
    such as `'Day 2: date — Use YYYY-MM-DD'` or `'Wallet 1: Unknown owner'`.
  - It returns `[]` when the draft is valid.
  - Paths map to labels: `days.N` → `Day N+1`, `days.N.items.M` → `Day N+1, item M+1`, and
    `people.N` → `Traveller N+1`; the same for wallets, currencies, legs, stays and categories.
- Produces
  `TripEditor({ initial: Trip; submitLabel: string; onSubmit: (trip: Trip) => Promise<SubmitResult>; lockedIds?: LockedIds })`,
  where:
  - `type SubmitResult = { ok: true } | { ok: false; message: string; stale?: boolean }`
  - `lockedIds` lists the ids expenses use. Their rows show "In use, rename only", and the remove
    button is hidden.
- What the editor does:
  - It keeps the draft in state. Each section edits one slice.
  - The add and remove buttons generate ids with `slugId`.
  - Plan items take a time as `HH:MM`, which sets `label` and `at`. An optional free label (such
    as "Evening") keeps `at` from the time field.
  - The submit button is disabled while `tripProblems(draft)` isn't empty. The problems show in
    one list at the top, and a "Problems (n)" link scrolls to them.
  - A `stale` result shows "Someone else changed this trip" with a **Reload** button
    (`window.location.reload()`); the draft stays in place.
  - Zone fields are a `<select>` of `Intl.supportedValuesOf('timeZone')`.
  - Currency fields are 3-letter text inputs, upper-cased.

- [ ] **Step 1: Write the tests.**
  - In `problems.test.ts`:
    - `tripProblems(thailandTrip)` is `[]`
    - a draft with `days[1].date = '1 Dec'` lists `'Day 2: date — Use YYYY-MM-DD'`
  - In `trip-editor.test.tsx`:
    - render with `threeZoneTrip`, change the trip name, submit, and `onSubmit` receives the new
      name
    - clear the only traveller's name and the submit button becomes disabled with
      "Problems (1)"
    - add a day: the day count goes up by one, with the next date
    - `onSubmit` resolving `{ ok:false, stale:true }` shows "Someone else changed this trip"
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the editor.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Add the trip editor"`

### Task 3: Start a trip from a blank form

**Files:**

- Modify: `src/app/new/page.tsx` (static shell plus a `<Suspense>` session check)
- Create: `src/components/editor/new-trip.tsx` (client), `src/components/editor/new-trip.test.tsx`
- Create: `src/lib/trip-api.ts`, `src/lib/trip-api.test.ts` (client fetch helpers)

**Interfaces:**

- Produces, in `trip-api.ts` (each returns `SubmitResult`-style Results and never throws on HTTP
  errors):
  - `createTrip(trip, personId): Promise<{ ok: true; id: string } | { ok: false; message: string }>`
  - `saveTrip(tripId, trip, updatedAt): Promise<{ ok: true; updatedAt: string } | { ok: false; message: string; stale: boolean }>`
  - `setTripStatus(tripId, status)`
  - `deleteTrip(tripId)`
  - `inviteMember(tripId, email, personId)`
  - `removeMember(tripId, email)`
  - `listMembers(tripId)`
- How `NewTrip` works:
  - **Step 1 asks** for the trip name, your name, the home zone (defaulting to the browser's
    `Intl.DateTimeFormat().resolvedOptions().timeZone`), the home currency (default `INR`) and the
    start date (default today).
  - **Step 2 shows** `TripEditor` with `blankTrip(...)`. On submit it calls
    `createTrip(trip, firstTravellerId)` and goes to `/t/<id>` with `router.push`.
  - **Room for Plan 4:** a "Paste from your AI" tab placeholder, so Plan 4 can add path A without
    restructuring.

- [ ] **Step 1: Write the tests.**
  - In `trip-api.test.ts`, with mocked fetch:
    - a 201 gives `{ ok:true, id }`
    - a 409 on `saveTrip` gives `stale:true`
    - a 422 passes the server `error` through
  - In `new-trip.test.tsx`: fill step 1, continue, submit. `fetch` is called with
    `POST /api/trips`, a body whose `trip.name` is the typed name, and
    `personId` equal to the slugged traveller id. The router `push` is called with `/t/abc`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the change.**
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Start a trip from a blank form"`

### Task 4: Trip settings: edit and members

**Files:**

- Create: `src/app/t/[tripId]/settings/page.tsx` (server: member access as in the trip page;
  passes the record, the member list and the ids in use)
- Create: `src/components/settings/trip-settings.tsx`, `src/components/settings/members.tsx`,
  `src/components/settings/trip-settings.test.tsx`
- Create: `src/lib/trip/in-use.ts`, `src/lib/trip/in-use.test.ts`. This moves the
  `idsStillInUse` logic out of `trip-routes.ts` into a shared `usedIds(expenses): LockedIds`,
  which `trip-routes.ts` now imports.
- Modify: `src/components/trip/trip-app.tsx` (a settings gear link in the header)

**Interfaces:**

- Produces:
  - `type LockedIds = { currencies: string[]; categories: string[]; wallets: string[]; people: string[] }`
  - `usedIds(expenses): LockedIds`
- What the settings page shows:
  - **Edit trip:** `TripEditor` with `saveTrip`. A 409 for ids in use shows the server message;
    a stale 409 shows the reload prompt.
  - **Members:**
    - lists email, role and linked traveller
    - the owner sees an invite form (email plus a traveller `<select>`, including "Not a
      traveller") and remove buttons (never on the owner)
    - members see the list only
  - **Archived trips:** the editor is read-only, with a notice and an owner-only **Unarchive**
    button.

- [ ] **Step 1: Write the tests.**
  - In `in-use.test.ts`, `usedIds` collects distinct ids.
  - In `trip-settings.test.tsx`:
    - as owner, inviting `bob@gmail.com` as `ravi` posts to `/api/trips/t1/members` and the
      list refreshes
    - as member, there's no invite form and no remove buttons
    - a PUT answered 409 with `{ error: 'Expenses still use wallet "ravi"…' }` shows that text
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the change.**
- [ ] **Step 4: Run them and the full green check.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Add trip settings and members"`

### Task 5: All trips, new trip, archive and delete

**Files:**

- Create: `src/app/trips/page.tsx` (server: lists `listForUser`, with active trips first, then
  archived)
- Create: `src/components/settings/trip-actions.tsx`, `src/components/settings/trip-actions.test.tsx`
- Modify:
  - `src/components/settings/trip-settings.tsx` (adds `TripActions`)
  - `src/components/trip/trip-app.tsx`. Archived trips get a banner and the "Add expense"
    button is hidden. The header gets an "All trips" link.

**Interfaces:**

- `TripActions({ tripId, name, role, status })`:
  - **Start a new trip** for an owner of an active trip: a confirm step, then
    `setTripStatus(tripId, 'archived')`, then `push('/new')`.
  - **Start a new trip** for a member: straight to `/new`, with nothing archived.
  - **Unarchive**: owner of an archived trip only.
  - **Delete trip**: owner only. The confirm input must equal `name` exactly. Then
    `deleteTrip`, then `push('/trips')`.

- [ ] **Step 1: Write the tests.**
  - As owner, "Start a new trip" then confirm calls PATCH `{ status:'archived' }` then
    `push('/new')`.
  - As member, it calls no PATCH and goes straight to `push('/new')`.
  - Delete stays disabled until the typed name matches, then calls DELETE.
  - A member sees no Delete.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement the change.**
- [ ] **Step 4: Run the full green check and `npm run build`.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "Add trips list, new trip, archive, delete"`
