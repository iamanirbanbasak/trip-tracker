# Public usage: sign in, upload an itinerary, get your trip

**Branch:** `public-usage` (from `main` at `b593df6`) · **Status:** approved 2 Dec 2026
**Builds on:** [`docs/future-scope.md`](../../future-scope.md), sections 3–5 (it replaces section 5.3, "no
accounts in v1")

## 1. Intent

Today the app serves one trip (Thailand, Nov–Dec 2026) for two people, with the itinerary
compiled into the code and no login. The goal is an app **anyone can use, any time**:

1. Sign in with a Google account.
2. Bring in an itinerary: copy the app's ready-made prompt into **any free AI chat they already
   use** (ChatGPT, Gemini, Claude…) together with their PDF, screenshot or text, and paste the
   answer back. Or fill in a blank form.
3. Check what was read, fix anything wrong, and get the same app this repo gives one trip
   today: day plan, Next up, tonight's stay, shared expenses, summary, offline mode, Nearby.
4. Share the trip with travel companions, who sign in with their own Google accounts.
5. When planning the next trip, **start a new trip**: the old one is archived, and the user
   uploads the new itinerary.

**Why:** the owner wants this to become a product anyone can use (see future-scope.md). Google
login is how many people can use one site at once with no one seeing anyone else's data.

**Hard rule: it costs the owner nothing to build or run.** No paid APIs, no paid plans, no
domain. Everything runs on free tiers: Vercel Hobby (non-commercial), Neon free, Google OAuth,
open-source libraries. This is why the server never calls an AI model.

## 2. Goals, non-goals, anti-goals

**Goals**

- Google sign-in through Better Auth. Every page and API call needs a signed-in user.
- Trips have **members**. The owner adds companions by their Gmail address. Members see and
  edit that trip; nobody else can see that it exists.
- Free itinerary import: copy prompt → user's own AI chat → paste back → required review step
  before the trip is created. A blank form is always available too.
- "Start a new trip" archives the current trip (read-only, still viewable). A separate
  owner-only "Delete trip" removes it and its expenses permanently.
- Everything the app does today keeps working for any trip, including offline mode.
- The current Thailand trip can be moved into the new system as the first real trip.

**Non-goals (this branch)**

- Phase 0 of future-scope.md: publishing a public repo, licence, community files.
- Public-launch extras: custom domain, bot checks, monitoring dashboards, auto-delete after N
  days, the full privacy policy and terms (a short in-app privacy note is in scope).
- A server-side AI extractor. The draft schema and normaliser are shared so one can be added
  later behind a setting, but it is not built now (it would cost money per import).
- File uploads to the server (nothing to upload: files go to the user's own AI chat).
- Settle-up, receipt photos, re-importing a revised itinerary as a diff, notifications.
- Email sending of any kind (no invite emails, no magic links).

**Anti-goals** (failure even if everything else works)

- Any user seeing, or being able to infer, another user's trip or expenses.
- Breaking or redeploying the live app on `main` before the owner merges after the trip.
- Creating a trip straight from AI output without the user reviewing it (a wrong flight time
  means a missed flight).
- Storing itinerary documents, passport numbers, PNRs or booking references.
- Any recurring or per-use cost to the owner.

## 3. Constraints

- **Stack stays:** Next.js 16.4 (App Router), React 19, Zod 4, Tailwind 4, shadcn/ui, SWR, Neon
  Postgres via `@neondatabase/serverless`, Vercel (`sin1`). TypeScript strict, Vitest.
- **This Next.js has breaking changes.** Read `node_modules/next/dist/docs/` before writing code,
  especially `01-app/02-guides/authentication.md` and `01-app/01-getting-started/16-proxy.md`
  (`middleware` is now `proxy`).
- `main` is frozen until the owner merges. **The public site uses the existing Neon database**
  (owner's decision, 3 Dec 2026). Development runs on a **Neon branch** of it (a free,
  copy-on-write copy, e.g. `dev`), never on its main branch, so live rows are never touched
  before launch. **Vercel preview deployments are turned off for this
  branch** (`vercel.json` → `git.deploymentEnabled`), because the Neon integration may hand
  previews the production database. Pre-merge testing is local (`localhost`) and automated.
- Zero cost (section 1): free tiers only; the `*.vercel.app` address.
- User standards (`~/.claude/CLAUDE.md`): named exports, no `any`, `catch (error: unknown)`,
  Result types for expected failures, tests for new code (aim for 80% coverage), mock external
  services, not internal modules.

## 4. Approaches considered

| Approach                                                                           | Trade-off                                                                         | Verdict    |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ---------- |
| **Grow the existing app** (trip becomes data, add auth and membership, add import) | Large refactor, but keeps every working, tested feature and the offline engine    | **Chosen** |
| Start a new app and port features over                                             | Clean start, but throws away working code and tests, and the two drift apart      | Rejected   |
| Keep the trip in code but load it from one JSON file at build time                 | About a day of work, but one trip per deployment; useless for "anyone can upload" | Rejected   |

Within the chosen approach:

| Decision                 | Choice                                                                                                     | Why                                                                                                                                                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Login                    | **Better Auth with the Google provider** (owner's decision)                                                | Users stay in our own Postgres, no per-user fees. Google means no passwords and no email service.                                                                                                                     |
| Sharing                  | **Trip members** (owner's decision)                                                                        | Keeps today's "two phones, one list"                                                                                                                                                                                  |
| Trip storage             | One JSONB document per trip (`trips.config`)                                                               | Always read and edited as a whole (future-scope.md 5.1)                                                                                                                                                               |
| Isolation                | App-level membership check in one server helper, plus tests                                                | Simple, testable. Postgres row-level security is left for later.                                                                                                                                                      |
| Getting the itinerary in | **User's own AI chat via a copy-paste prompt** (owner's decision), plus a blank form                       | Free forever, and the itinerary never passes through a server-side AI. Rejected: a provider's free API tier (shared limits that can change or end; free tiers may use the data); form only (too slow for long trips). |
| Production database      | **The existing Neon database, upgraded in place** (owner's decision). A Neon backup branch is taken first. | One database to run, at no cost. Rollback is restoring the backup branch. Rejected: a new database with copied expenses (the owner wants to keep this one).                                                           |

## 5. Design

### 5.1 The trip as data

Follow future-scope.md section 3. Briefly:

- `src/lib/trip/schema.ts`: `tripSchema` (Zod) for the full trip: name, home zone and currency,
  people, currencies with `rateToHome`, wallets, categories, `legs` (flights and other legs that
  cross zones), days with items, stays, optional budget, `countryCodes`.
- Every `lib/` module takes `trip` as an argument instead of importing constants:
  `dayByDate(trip, date)`, `zoneAt(trip, instant)` from a `legs` timeline,
  `stayForNight(trip, date)`, `convert(trip, …)`, `makeExpenseSchema(trip)`, and so on.
- Components get the trip from a `TripProvider` context.
- **`examples/thailand-2026.json`** is generated from today's constants by a script
  (`scripts/export-thailand-trip.ts`). Every existing test runs against it, proving the refactor
  changed nothing. The script is rerun at merge time, so any itinerary edits made on `main` during
  the trip carry over.
- A second, structurally different fixture (3 time zones, 1 traveller, non-INR home currency)
  must also render and pass the tests.
- UI text that names India or Thailand (see the table in future-scope.md section 2) becomes
  generic, driven by the trip: "home time", the zone's short name, the trip's currency symbols.
- Nearby: keep the Thailand pack and add a generic fallback pack, chosen by `trip.countryCodes`.

### 5.2 Accounts and sign-in

- Better Auth with the Google social provider, stored in the same Postgres (its own `user`,
  `session`, `account` and `verification` tables, created by its migration tooling).
- Route handler at `app/api/auth/[...all]/route.ts`. A sign-in page at `/login` with one
  "Continue with Google" button.
- The Next.js `proxy` redirects signed-out visitors to `/login`. **Authorisation is never left to
  the proxy alone:** every route handler and server component re-checks the session.
- Sign-out clears this user's cached trips, expense lists and outbox from the device, so a shared
  phone can't show the previous user's data.

### 5.3 Trips, members and isolation

```text
trips
  id            text PK            -- random, unguessable (e.g. 21-char nanoid)
  owner_id      text → user.id
  status        text               -- 'active' | 'archived'
  config        jsonb              -- the trip document (5.1)
  schema_version int
  created_at, updated_at, archived_at

trip_members
  trip_id       text → trips.id ON DELETE CASCADE
  user_id       text → user.id     -- null until the invitee first signs in
  email         text               -- lower-cased Gmail address the owner typed
  role          text               -- 'owner' | 'member'
  person_id     text               -- which traveller in trip.people this account is
  PRIMARY KEY (trip_id, email)

expenses
  …all current columns…
  trip_id       text NOT NULL → trips.id ON DELETE CASCADE
  INDEX (trip_id, spent_at DESC)
```

- **Inviting:** the owner types a companion's email address and picks which traveller they are.
  No email is sent. The owner tells them to sign in. On sign-in, any `trip_members` row whose
  email matches the user's **verified** Google email is claimed (its `user_id` filled in).
- **Roles:** both owners and members can view the trip, log and edit expenses, and edit the
  itinerary. Only the owner can manage members, archive, unarchive and delete.
- **"Logged by"** defaults to the traveller linked to the signed-in account (`person_id`), so the
  current "who are you?" picker is only shown when no link exists.
- **Isolation rule:** every read and write goes through one server helper,
  `requireTripAccess(tripId, { role })`. It loads the session and the membership row, and returns
  **404, not 403**, when the user isn't a member, so a trip id reveals nothing. Expense queries
  always filter by `trip_id` **and** go through that helper. Tests (6) prove a second user can't
  read, write, list or guess their way into another user's trip.

### 5.4 Routes

| Route                               | Purpose                                                                                                                            |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `/login`                            | Google sign-in                                                                                                                     |
| `/`                                 | Signed in: open the user's most recent active trip, or show "Upload your itinerary" if none. Also lists archived and shared trips. |
| `/new`                              | Copy prompt → paste answer (or blank form) → review → create (5.5)                                                                 |
| `/t/[tripId]`                       | Today's app for one trip                                                                                                           |
| `/t/[tripId]/settings`              | Members, edit itinerary/people/wallets/rates, Start a new trip, Delete                                                             |
| `/api/auth/[...all]`                | Better Auth                                                                                                                        |
| `/api/trips`, `/api/trips/[tripId]` | Create, read, update, archive, delete                                                                                              |
| `/api/trips/[tripId]/members`       | Add and remove members (owner only)                                                                                                |
| `/api/trips/[tripId]/expenses[/id]` | Today's expense handlers, scoped to the trip                                                                                       |

### 5.5 Itinerary import (free: the user's own AI)

The page `/new` offers two ways in, and both end at the same review screen.

**A. "Use your AI" (main path)**

1. The page shows short steps and a **Copy prompt** button. The prompt holds:
   - the instructions
   - the JSON Schema of `tripDraftSchema` (generated with Zod 4's `z.toJSONSchema`)
   - the rule to answer with one JSON object only
   - the rule not to include passport numbers, PNRs or booking references
2. The user opens any AI chat, pastes the prompt, attaches their PDF or screenshots (or pastes
   the text), and copies the answer.
3. The user pastes the answer into the app. **All parsing happens in the browser.** The parser
   strips code fences and any text around the JSON, takes the first JSON object, and validates it
   against `tripDraftSchema`.
4. **If it doesn't validate**, the app lists the problems in plain words ("Day 3 has no date")
   and offers **Copy fix-up prompt**: the errors plus a request to resend corrected JSON, for the
   user to paste back into the same chat.
5. If it validates: normalise, then review.

**B. Blank form:** start the review screen empty and type the trip in.

**The draft schema is looser than the final one:**

- Most fields can be null.
- Each item carries `needsReview` and a short `sourceQuote`.
- It has **no fields** for passport numbers, PNRs or booking references.
- It never holds exchange rates, opening balances or wallets. Users enter those on the review
  screen.

**Normalise (code, unit-tested, runs in the browser):** this step

- validates IANA zones and ISO currencies
- sorts items and computes `at` minutes
- builds the zone timeline from legs
- fills default categories
- creates default wallets (one cash pocket per traveller in the main local currency, plus a card)
- flags gaps

**Review (required):** an editable, mobile-first form covering days, items, legs, stays,
travellers, home currency, rates and cash. `needsReview` fields are highlighted, with their source
quote.

**Create:** `POST /api/trips` validates the final trip with `tripSchema` on the server too. The
trip is saved with `status = 'active'`, the creator is owner, and the user lands on
`/t/[tripId]`. Request bodies are a few KB of JSON, well under Vercel's 4.5 MB limit.

**Later, optionally:** a server-side extractor can feed the same normaliser behind a setting. It
is not built in this branch.

### 5.6 Start a new trip, archive and delete

- **Start a new trip** (in trip settings and on `/`): confirm, archive the current trip (if the
  user owns it; members just leave it on the list), then go to `/new`.
- **Archived trips** stay viewable read-only, with no adding or editing expenses. The owner can
  unarchive.
- **Delete trip** (owner only): a typed confirmation, then deletes the trip, its members and its
  expenses (cascade). All members lose it.

### 5.7 Offline

As future-scope.md 5.4, with one change: everything is keyed by **user + trip**:

- the cached trip document
- the cached expense list
- the outbox (`trip-outbox-v1` → `outbox:{userId}:{tripId}`)
- the SWR keys

When offline, a signed-in user's last trips still open from the cache. Queued writes send once
there's signal and a valid session. If the session expired, the app asks them to sign in again
before sending. The service worker caches `/t/[tripId]` pages, not just `/`.

### 5.8 Moving the Thailand trip over (at merge time)

Everything happens in the existing database, in this order:

1. **Back up:** create a Neon branch of the production branch (e.g. `backup-before-public`).
   Rollback is restoring from it.
2. **Rehearse:** run steps 3–5 on a fresh Neon branch first and check the app against it.
3. **Migrate in place:** migration 001 creates the Better Auth, `trips` and `trip_members`
   tables and adds `expenses.trip_id` as **nullable**. It never drops or rewrites existing
   columns.
4. **Backfill:** run `scripts/migrate-thailand-trip.ts`. It:
   - creates the Thailand trip from `examples/thailand-2026.json` (regenerated from `main`)
   - adds the owner's and Ravi's Gmail addresses as owner and member, linked to their
     travellers
   - sets `trip_id` on every existing expense

   It is dry-run by default and idempotent.

5. **Tighten:** migration 002 sets `expenses.trip_id NOT NULL` and adds the index, only after the
   backfill leaves no row without a trip.
6. **Deploy** the merged app. `DATABASE_URL` is unchanged.

**The fixture keeps today's ids exactly** (people `asha` and `ravi`; wallets `asha`,
`ravi`, `reserve` and `card`; today's category ids), so every copied expense passes
`makeExpenseSchema(trip)`.

### 5.9 Settled details

- **Editing a trip that already has expenses:** a traveller, wallet, currency or category that
  expenses use can't be removed. It can only be renamed.
- **Two members saving trip edits at once:** each save sends the `updated_at` it loaded. The
  server refuses a stale save (409) and the page reloads the latest version. Expenses keep
  today's per-row behaviour.
- **More than one active trip:** allowed. `/` opens the most recently opened active one.
- **Matching invites:** emails are compared lower-cased. For `gmail.com` and `googlemail.com`,
  dots and `+tags` in the local part are ignored. Only Google-verified emails can claim an invite.
- **Long offline stretches:** sessions last 30 days and renew on use. An expired session never
  drops queued expenses. They wait for sign-in.

### 5.10 Configuration

| Variable                                   | Purpose                                                                                                                             |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                             | Postgres: the existing Neon database in production; a Neon branch of it for development                                             |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`    | Better Auth                                                                                                                         |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth client (owner creates it once in Google Cloud Console, free; redirect URIs for `localhost` and the production address) |

Replace `CREATE TABLE IF NOT EXISTS` with versioned SQL migrations in `migrations/` and a
`npm run db:migrate` script.

## 6. Testing

- **Existing tests** keep passing against the Thailand fixture.
- **New unit tests:**
  - the schema
  - the normaliser (overnight legs, 3+ zones, crossing the date line, "~11:00" and "Evening"
    labels)
  - zone timelines
  - `makeExpenseSchema`
- **Isolation tests at the API level**, with two signed-in test users. A second user gets a 404
  when they:
  - list, read, update or delete another user's trip or expenses
  - add themselves as a member
  - guess a trip id

  Archived trips reject writes.

- **The paste parser** is tested against sample AI answers: answers wrapped in code fences,
  answers with extra text around the JSON, invalid JSON, schema errors, and the fix-up prompt
  those errors produce. The test answers are synthetic itineraries, never real people's documents.
- **One end-to-end pass** in a browser (Playwright): sign in with a test session, create a trip
  from the blank form, log an expense, archive, start a new trip.

## 7. Build stages (each ends green: lint, typecheck, tests, build)

1. **Trip as data:** schema, Thailand fixture plus export script, thread `trip` through `lib/` and
   components. Behaviour unchanged.
2. **Database and auth:**
   - migrations
   - Better Auth with Google
   - `trips`, `trip_members`, `trip_id` on expenses
   - `requireTripAccess`
   - per-user and per-trip offline keys
   - isolation tests
3. **Trip lifecycle:**
   - `/`, `/t/[tripId]`, settings, members and invites
   - the blank-form create and review UI
   - Start a new trip, archive, delete
4. **Free import:** draft schema, prompt and fix-up prompt, paste parser, normaliser, wired into
   the review screen.
5. **Handover:**
   - the Thailand migration script
   - `.env.example`
   - a README section on the new setup, including a free-tier setup guide for Google OAuth and
     Neon
   - a future-scope.md update (accounts and free import are now v1)

## 8. Left to the builder

- Exact UI layout of the login, upload, review and settings screens. Follow the existing visual
  style.
- Migration tool choice: plain SQL files plus a small runner, or Drizzle (free and open source
  either way).
- The prompt wording, and the exact `tripDraftSchema` field list within the rules above.
