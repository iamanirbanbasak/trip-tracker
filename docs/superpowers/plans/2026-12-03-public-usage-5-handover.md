# Public usage, Plan 5 of 5: handover — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (the owner chose
> Native).

**Goal:** Everything needed to go live is ready for the owner to add credentials and merge:

- the script that moves the Thailand trip and its expenses into the new tables, in place
- the configuration and its documentation
- preview deployments of this branch blocked

**Spec:** [`docs/superpowers/specs/2026-12-02-public-usage-design.md`](../specs/2026-12-02-public-usage-design.md)
(sections 3, 5.8, 5.10; build stage 5).

## Global Constraints

- **No database connections during the build:** the script is tested against PGlite only.
- **Dry run by default:** the script changes nothing without `--apply`, and running it twice
  changes nothing more.
- **Zero cost:** free tiers only.

## Review Focus

1. **Running the script twice** creates no second trip and moves no expense twice. _Task 1._
2. **The owner hasn't signed in yet:** the trip is still reachable once they do, because their
   invite is claimed by email. _Task 1._
3. **Expenses already in a trip** are never moved. _Task 1._

---

### Task 1: Thailand migration script

- **Files:**
  - `src/lib/server/migrate-thailand.ts` (logic)
  - `src/lib/server/migrate-thailand.test.ts`
  - `scripts/migrate-thailand-trip.ts` (command line: reads `DATABASE_URL`; flags `--owner`,
    `--member`, `--apply`)
- **Produces:**
  - `migrateThailandTrip(sql, { trip, owner: { email, personId }, member?: { email, personId }, apply })`
  - It returns `{ tripId, created: boolean, expensesMoved: number }`.
- **Behaviour:**
  - It reuses the trip the owner already has under the same name, else creates one. The owner is
    linked to their Better Auth user if it exists; otherwise the row waits, unclaimed, for their
    sign-in.
  - The member is added the same way.
  - It sets `trip_id` only on expenses where it is null.

### Task 2: Configuration and docs

- **Files:**
  - `.env.example`
  - `vercel.json` (`git.deploymentEnabled.public-usage: false`)
  - `README.md` (a "Going live" section with the free setup for Google OAuth, Neon and Vercel,
    in the order from spec 5.8)
  - `docs/future-scope.md` (status)
