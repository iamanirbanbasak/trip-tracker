# Future scope: from one trip to any trip

> **Goal:** make this project open source so that **anyone can upload their itinerary** (a PDF, a
> doc, a screenshot or pasted text) and, **within a few minutes**, get the same app this repo
> gives one trip today: the day plan, Next up, tonight's stay, the shared expense tracker, the
> summary, offline mode and Nearby.
>
> **Who it's for:** everyone, not just developers. The main way in is a **public website** where
> people upload their itinerary with no setup and no account needed. Developers can still host
> their own copy from the open-source repo.

This document covers what has to change, file by file, and in what order. **Timing:** this starts
after the current trip ends on 2 Dec 2026.

---

## 0. Before anything else: timing and privacy

The app in this repo is in use for a real trip, and that comes first.

- **Don't make this repo or its deployment public until the trip is over.** The README and the
  git history hold real travel dates, hotels, flight numbers and the live URL, and the live app
  has **no login**: anyone with the URL can edit or delete every expense.
- **Open source from a fresh repo.** Copy the code into a new repository, remove the personal
  data (section 7), and publish it as one clean initial commit. Keep this repo private as the
  archive. Rewriting history with `git filter-repo` is possible but easy to get wrong. A fresh
  repo can't leak what it never held.

---

## 1. The 3-minute experience we want

```mermaid
flowchart LR
    U["Upload itinerary<br/>PDF · DOCX · image · text"] --> X["Extract<br/>Claude → structured Trip draft"]
    X --> N["Normalise<br/>time zones, currencies, ordering"]
    N --> R["Review & edit<br/>days · flights · stays · people · cash"]
    R --> C["Create trip<br/>/t/[tripId] + share link"]
    C --> P["Install on phones<br/>Add to Home Screen"]
```

1. **Upload:** drop in an itinerary file, or paste text.
2. **Extract:** about 30–90 seconds, with live progress: "Found 9 days, 3 hotels, 2 flights…".
3. **Review:** a form with every day, plan item, flight and stay prefilled. The user fixes
   anything wrong and adds who's travelling, the home currency, the cash they're carrying and
   the rates they bought at.
4. **Create:** the trip gets its own URL plus a share link for travel companions. Everything this
   app does today works for that trip.

---

## 2. Where the code stands today

The architecture is already a good base: a thin API, Zod validation, a storage interface, an
offline outbox, pure functions in `lib/` and about 77 tests. **The problem is that the trip itself
is compiled into the code as TypeScript constants**, and about 15 files import them directly.

| What                 | Where it's hard-coded today                                              | Why it blocks "any trip"                     |
| -------------------- | ------------------------------------------------------------------------ | -------------------------------------------- |
| Days and plan items  | `ITINERARY` in [`src/lib/itinerary.ts`](src/lib/itinerary.ts)            | One fixed list of days                       |
| Trip window          | `TRIP_DATES`, `FIRST_DAY`, `LAST_DAY` (derived at module load)           | Can't vary per trip                          |
| Clock switching      | `LANDED_IN_THAILAND`, `LANDED_IN_INDIA`, `zoneAt()`                      | Only two zones, two fixed instants           |
| Hotels               | `STAYS` in [`src/lib/stays.ts`](src/lib/stays.ts)                        | One fixed list                               |
| People               | `PEOPLE` in [`src/lib/trip-config.ts`](src/lib/trip-config.ts)           | Exactly two named travellers                 |
| Wallets              | `WALLETS`, `WalletId` union                                              | Four fixed pockets                           |
| Currencies and rates | `Currency` union, `INR_RATE`, `ENTRY_CURRENCIES`                         | THB/USD/INR only, INR as base                |
| Expense validation   | `expenseInputSchema` in [`src/lib/expense.ts`](src/lib/expense.ts)       | `z.enum`s are built from the constants above |
| Database             | `expenses` table in [`src/lib/server/store.ts`](src/lib/server/store.ts) | No `trip_id`, so one database means one trip |
| Nearby               | [`src/lib/nearby.ts`](src/lib/nearby.ts)                                 | Thailand tips and emergency numbers          |

### Hard-coded UI text and logic

| File                                                                                                                                                       | What's trip-specific                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [`trip-app.tsx`](src/components/trip/trip-app.tsx)                                                                                                         | "Thailand trip" title, `IndiaClock`, `PEOPLE[0]` default                                                                            |
| [`india-clock.tsx`](src/components/trip/india-clock.tsx)                                                                                                   | The "home clock" is always India → becomes `HomeClock`                                                                              |
| [`day-view.tsx`](src/components/trip/day-view.tsx), [`next-up-card.tsx`](src/components/trip/next-up-card.tsx)                                             | "India time" labels compare against `HOME_TIME_ZONE`                                                                                |
| [`expense-sheet.tsx`](src/components/trip/expense-sheet.tsx)                                                                                               | Per-wallet default currency map, "Pad thai at Jomtien" placeholder, "India/Thai time" label, card tip about picking baht, rate line |
| [`summary-view.tsx`](src/components/trip/summary-view.tsx)                                                                                                 | Filters wallets by literal ids, "Spent in Thailand so far", "own baht" copy, Travel card note                                       |
| [`stay-card.tsx`](src/components/trip/stay-card.tsx)                                                                                                       | Overnight-flight message written out by hand                                                                                        |
| [`nearby-view.tsx`](src/components/trip/nearby-view.tsx)                                                                                                   | "Download offline areas for Pattaya, Koh Samet and Bangkok"                                                                         |
| [`logger-picker.tsx`](src/components/trip/logger-picker.tsx), [`expense-row.tsx`](src/components/trip/expense-row.tsx)                                     | Read `PEOPLE` directly                                                                                                              |
| [`day-strip.tsx`](src/components/trip/day-strip.tsx), [`all-expenses-view.tsx`](src/components/trip/all-expenses-view.tsx), [`stats.ts`](src/lib/stats.ts) | Read `ITINERARY` / `TRIP_DATES` directly                                                                                            |
| [`layout.tsx`](src/app/layout.tsx), [`manifest.ts`](src/app/manifest.ts), [`icon.tsx`](src/app/icon.tsx)                                                   | Title, description and the ฿ icon                                                                                                   |
| [`vercel.json`](vercel.json)                                                                                                                               | Functions pinned to Singapore (fine for us, wrong default for everyone)                                                             |

---

## 3. The core change: a trip is data, not code

Define one `Trip` document (a Zod schema plus a published JSON Schema) that holds everything the
constants hold today. Every `lib/` function takes a `trip` argument instead of importing a
constant, and components get the trip from a React context.

```ts
// src/lib/trip/schema.ts (sketch)
export const tripSchema = z.object({
  schemaVersion: z.literal(1),
  name: z.string(), // "Thailand, Nov 2026"
  homeTimeZone: z.string(), // IANA, e.g. "Asia/Kolkata"
  homeCurrency: z.string().length(3), // ISO 4217, e.g. "INR"
  people: z.array(z.object({ id: z.string(), name: z.string() })).min(1),
  currencies: z.array(
    z.object({
      code: z.string().length(3), // "THB"
      rateToHome: z.number().positive(), // 2.85 = ₹ per ฿ (the rate you bought at)
      entry: z.boolean(), // can you log a spend in it?
    }),
  ),
  wallets: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      shortLabel: z.string(),
      currency: z.string().length(3),
      opening: z.number().nullable(), // null = card / no fixed pot
      owner: z.string().nullable(), // person id
      note: z.string().optional(), // "Zero forex markup…"
    }),
  ),
  categories: z.array(z.object({ id: z.string(), label: z.string(), slot: z.number() })),
  legs: z.array(
    z.object({
      // flights, trains, ferries that cross zones
      kind: z.enum(['flight', 'train', 'bus', 'ferry', 'other']),
      label: z.string(), // "TV 101 CCU → BKK"
      departAt: z.iso.datetime({ offset: true }),
      departZone: z.string(),
      arriveAt: z.iso.datetime({ offset: true }),
      arriveZone: z.string(),
    }),
  ),
  days: z.array(
    z.object({
      date: z.string(),
      title: z.string(),
      place: z.string(),
      timeZone: z.string(),
      items: z.array(
        z.object({
          label: z.string(),
          at: z.number(),
          text: z.string(),
          timeZone: z.string().optional(),
        }),
      ),
    }),
  ),
  stays: z.array(/* same shape as today's Stay */),
  budget: z.object({ low: z.number(), high: z.number(), currency: z.string() }).optional(),
  countryCodes: z.array(z.string().length(2)), // picks the Nearby packs
})
```

### What each module becomes

| Today                                              | Becomes                                                                                                                                                                             |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ITINERARY`, `TRIP_DATES`, `FIRST_DAY`, `LAST_DAY` | `tripDates(trip)`, `dayByDate(trip, date)`                                                                                                                                          |
| `LANDED_IN_*` + `zoneAt(instant)`                  | `zoneTimeline(trip)` built from `legs` (each arrival switches the zone), then `zoneAt(trip, instant)`. This handles any number of zones, including multi-country trips and transit. |
| `INR_RATE`, `convert()`                            | `convert(trip, amount, from, to)` through `rateToHome`                                                                                                                              |
| `WALLETS`, `walletBalances()`                      | Read `trip.wallets`; the summary groups "cash" wallets by `opening !== null` instead of literal ids                                                                                 |
| `PEOPLE`                                           | `trip.people`; the logger picker works for 1–N people                                                                                                                               |
| `expenseInputSchema`                               | `makeExpenseSchema(trip)`, which builds the enums at runtime from the trip and is used by both the sheet and the API                                                                |
| `STAYS`, `stayForNight()`                          | `stayForNight(trip, date)`; "night on a flight" comes from `legs` instead of hand-written text                                                                                      |
| `nearby.ts`                                        | Country packs (`src/lib/nearby/packs/th.ts`, `in.ts`, …) plus a generic fallback pack, chosen by `trip.countryCodes`                                                                |

**Keep the current trip as the first fixture:** `examples/thailand-2026.json`, with personal
details replaced. Every existing test then runs against it, which proves the refactor changed
nothing.

---

## 4. Itinerary import (the "upload and it's ready" part)

### 4.1 Pipeline

| Step                        | What happens                                                                                                                                                        | Notes                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1. Upload                   | `POST /api/import` with a file or text                                                                                                                              | Max ~10 MB. PDF, DOCX, PNG/JPG, TXT/MD.                                        |
| 2. Prepare                  | PDF and images go to Claude as-is (document and image blocks). DOCX is converted to text server-side (e.g. with a library like `mammoth`).                          | Don't store the original file by default; process it in memory and discard it. |
| 3. Extract                  | One Claude Messages API call with **structured outputs** (`output_config.format` built from a `tripDraftSchema`), so the response is valid JSON matching the schema | Stream progress to the UI                                                      |
| 4. Normalise (code, not AI) | Check IANA zones and ISO currencies, sort items, compute `at` minutes, build `legs` → zone timeline, fill default categories, flag gaps                             | Deterministic, unit-tested                                                     |
| 5. Review                   | An editable form. Every field the model wasn't sure about is highlighted.                                                                                           | **Required, not polish:** a wrong flight time means a missed flight            |
| 6. Create                   | Save the trip, generate links, redirect to `/t/[tripId]`                                                                                                            |                                                                                |

### 4.2 Extraction details

- **Model:** `claude-opus-5-5` with adaptive thinking. Itineraries are messy (mixed time zones,
  "~11:00", "evening", overnight legs), and this is where accuracy matters. Once the eval set
  (4.4) exists, cheaper models can be measured against it if cost becomes a concern.
- **Draft schema ≠ final schema.** `tripDraftSchema` lets most fields be `null` and adds
  `needsReview: boolean` and `sourceQuote: string` per item, so the review screen can show _why_
  a value was chosen.
- **What the model doesn't do:** set exchange rates, invent opening balances, or add wallets.
  Those come from the user on the review screen. Rates can be prefilled from a public FX API (one
  option), with a clear "change this to the rate you actually bought at" prompt.
- **Refusals and errors:** check `stop_reason` before reading content, enable the server-side
  `fallbacks` option, and map API errors to "Couldn't read this file, try pasting the text".
- **Rough cost estimate:** a 10-page itinerary might be ~15–20k input tokens and ~6–10k output
  tokens. At $4 / $20 per million tokens, that's **very roughly $0.10–$0.30 per import**. Measure
  real numbers from `response.usage` before quoting anything publicly.

### 4.3 No API key? Still works

Self-hosters may not have an Anthropic key, so import must not be the only way in:

1. **Manual editor:** the same review form, starting empty.
2. **JSON import:** publish `trip.schema.json` and a "copy this prompt" button. Users paste their
   itinerary into any AI chat they like, then paste the JSON back. The same validation and review
   screen applies.
3. **Example trips:** "Start from the Thailand example" to try the app straight away.

### 4.4 Quality: an extraction eval set

- `evals/itineraries/` holds 10–20 **synthetic** itineraries (never real people's documents): a
  travel-agent PDF, a hand-typed Google Doc, a booking-confirmation screenshot, a multi-country
  trip, a trip crossing the date line, a road trip with no flights.
- Each has an expected `trip.json`. A script scores days, items, legs, stays and times, and runs
  in CI on demand (not on every PR, because it costs money).

---

## 5. Multi-trip storage, sharing and offline

### 5.1 Data model

```text
trips
  id              text PK        -- short random id used in URLs
  config          jsonb          -- the Trip document (section 3)
  schema_version  int
  edit_token_hash text           -- hash of the secret in the edit link
  view_token_hash text           -- hash of the secret in the read-only link
  created_at, updated_at timestamptz

expenses
  …all current columns…
  trip_id         text NOT NULL REFERENCES trips(id) ON DELETE CASCADE
  paid_from / logged_by / currency / category: validated against the trip, not a DB enum
  INDEX (trip_id, spent_at DESC)
```

- Store the itinerary as **JSONB on the trip**. It's always read and edited as a whole, so
  separate `days`/`items` tables aren't worth it yet.
- **Replace `CREATE TABLE IF NOT EXISTS`** with real migrations (versioned SQL files, or a tool
  like Drizzle), because the schema will keep changing from now on.
- `ExpenseStore` methods all take `tripId`; add a `TripStore` (`get`, `create`, `update`,
  `delete`). The file store keeps working for local development.

### 5.2 Routes

> This repo runs a Next.js version with breaking changes. Read the routing and `params` guides in
> `node_modules/next/dist/docs/` before building these.

| Route                               | Purpose                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------- |
| `/`                                 | Landing page: "Upload itinerary", "Start from scratch", "Try the demo trip" |
| `/new`                              | Upload → progress → review → create                                         |
| `/t/[tripId]`                       | Today's app, for one trip                                                   |
| `/t/[tripId]/edit`                  | Edit the itinerary, people, wallets and rates after creation                |
| `/t/[tripId]/manifest.webmanifest`  | A per-trip manifest, so the home-screen icon shows that trip's name         |
| `/api/trips`, `/api/trips/[tripId]` | Trip CRUD                                                                   |
| `/api/trips/[tripId]/expenses[/id]` | The existing expense handlers, now scoped to a trip                         |
| `/api/import`                       | The extraction endpoint (section 4)                                         |

### 5.3 Access (no accounts in v1)

- On creation you get an **edit link** (`/t/abc123?k=<secret>`) and a **view link**. The secret
  is kept on the device after first open, so the URL doesn't need to carry it again.
- The API checks the token hash on every write. That alone fixes today's "anyone with the URL can
  delete expenses" problem.
- Accounts (magic-link email, "my trips", trip members) come later (section 11).

### 5.4 Offline

- Outbox and SWR keys are namespaced by `tripId` ([`outbox.ts`](src/lib/outbox.ts),
  [`use-expenses.ts`](src/hooks/use-expenses.ts)), so two trips on one phone never mix.
- The trip document is cached on the device (IndexedDB or localStorage), so the day plan opens in
  airplane mode.
- The service worker ([`public/sw.js`](public/sw.js)) caches `/t/[tripId]` routes, not just `/`.

---

## 6. Generalising the UI

| Area        | Change                                                                                                                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header      | Trip name from `trip.name`; `HomeClock` shows home-zone time only while you're away from it                                                                                                  |
| Time labels | "India time" / "Thai time" become zone names derived from the IANA zone (e.g. via `Intl.DateTimeFormat` with `timeZoneName`), or a short label stored on the trip                            |
| Add expense | Currency, wallet and person options come from the trip; a wallet's default currency is `wallet.currency`; generic placeholder ("Lunch, ferry tickets…"); wallet tips come from `wallet.note` |
| Summary     | "Spent so far" headline in home currency; cash wallets found by `opening !== null`; "Who paid" works for 1–N people                                                                          |
| Stay card   | In-transit nights come from `legs` ("Overnight on TV 101")                                                                                                                                   |
| Nearby      | Country packs; offline-maps hint lists `trip.days[].place`                                                                                                                                   |
| Icon        | The currency symbol of the trip's main entry currency, or a neutral icon                                                                                                                     |
| Region      | Remove the `sin1` pin from `vercel.json` by default; document how to pin a region near your database                                                                                         |
| Language    | Keep strings in one module so translations can be added later                                                                                                                                |

---

## 7. Open-source readiness checklist

**Remove personal data (in the new repo)**

- [ ] Travellers' names, hotel phone numbers, flight numbers and the live URL removed from the
      code, README and tests; the example trip uses made-up people
- [ ] No travel documents (`*.pdf` is already ignored; keep it that way)
- [ ] No production URLs or database ids anywhere

**Licence and community files**

- [ ] `LICENSE`: **MIT** if you just want people to use it; **AGPL-3.0** if you want anyone
      running a modified hosted copy to share their changes (an open decision)
- [ ] `CONTRIBUTING.md` (setup, tests, how to add a Nearby country pack or an eval itinerary)
- [ ] `CODE_OF_CONDUCT.md`, `SECURITY.md` (how to report a vulnerability privately)
- [ ] Issue templates: bug, feature, "this itinerary didn't import well" (with a reminder to
      strip personal details)

**Tooling**

- [ ] GitHub Actions on every PR: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`
- [ ] Dependabot or Renovate for dependencies
- [ ] A "Deploy to Vercel" button that asks for `DATABASE_URL` and, optionally, `ANTHROPIC_API_KEY`
- [ ] A seed/demo script that loads `examples/thailand-2026.json`

**Docs**

- [ ] Rewrite the README for the general product: what it does, a screenshot, a 5-minute self-host
      guide, an architecture section (the current diagrams, generalised)
- [ ] Publish `trip.schema.json` and document it, so people can write trips by hand or with any tool

**Environment variables (`.env.example`)**

| Variable             | Required       | Purpose                                                                  |
| -------------------- | -------------- | ------------------------------------------------------------------------ |
| `DATABASE_URL`       | for production | Postgres connection string (Neon works; any Postgres should)             |
| `ANTHROPIC_API_KEY`  | optional       | Turns on itinerary import; without it, manual and JSON import still work |
| `APP_URL`            | yes            | Absolute URL for share links and the manifest                            |
| `IMPORT_DAILY_LIMIT` | optional       | Imports per IP per day, so a public instance can't run up the API bill   |

---

## 8. Security, privacy and abuse

| Risk                                                  | Mitigation                                                                                                                                                                    |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Anyone can edit any trip                              | Edit/view tokens (5.3); hashed in the database, compared in constant time                                                                                                     |
| Itineraries hold passport numbers, PNRs, booking refs | The prompt says not to extract identity documents or booking references; the draft schema has no field for them; original files are never stored                              |
| Prompt injection in uploaded files                    | The model gets no tools, and its output only passes through the schema; links (Maps, phone) are built by code from validated fields, never copied raw; React escapes all text |
| API bill abuse on public instances                    | Rate-limit `/api/import` per IP and per day, cap file size and pages, require a token to create more than N trips per day                                                     |
| Trip enumeration                                      | Random, non-sequential trip ids; the view token is needed even to read                                                                                                        |
| Data lifetime                                         | A "Delete this trip" button that removes all its data; optional auto-delete N days after the trip ends                                                                        |
| SQL injection                                         | Keep the tagged-template queries already used in `store.ts`                                                                                                                   |

---

## 9. Running a public site everyone can use

Self-hosting is for developers. For everyone else, there needs to be one public site where they
upload an itinerary and get a trip, with nothing to install and no account required.

### 9.1 What the public site needs on top of the open-source code

| Need                             | Why                                                             | What to build                                                                                                                                                                |
| -------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A spending cap on AI imports** | Every upload costs money (section 4.2) and you pay the API bill | A free daily limit per visitor and an overall monthly budget; when the budget runs out, the upload page switches to manual or JSON import (4.3) instead of failing           |
| **Protection against abuse**     | Bots can create trips or uploads in bulk                        | Rate limits per IP; a bot check (e.g. a CAPTCHA-style challenge) on create and import; file size and page caps                                                               |
| **Privacy policy and terms**     | People upload real travel plans                                 | A plain-language page: what's stored, that original files aren't kept, that the itinerary is sent to an AI provider for reading, how to delete a trip, how long data is kept |
| **Deleting data**                | Privacy laws in many countries require it, and people expect it | "Delete this trip" in the app, plus automatic deletion some time after the trip ends (for example 90 days), with a warning first                                             |
| **Monitoring**                   | You need to know when imports fail or costs jump                | Log import success/failure and token usage per import (no itinerary content in logs); error tracking; a weekly cost check                                                    |
| **A short domain and branding**  | A `*.vercel.app` URL is hard to share and remember              | A project name, logo and domain, so "Add to Home Screen" shows a proper name and icon                                                                                        |
| **Mobile-first onboarding**      | Most people will open it on a phone                             | The upload, review and install steps must work well on a phone screen, including uploading a PDF from the phone's Files app                                                  |

### 9.2 Running costs to plan for

All of these have free tiers that cover a small launch. Check current pricing before launch,
because limits change.

| Item                              | What drives the cost                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Hosting (Vercel or similar)       | Page views and function time; a hobby/free plan may not allow a public product at scale, so check the terms   |
| Database (Neon or other Postgres) | Storage and compute hours; trips and expenses are small, so this stays cheap for a long time                  |
| AI imports (Anthropic API)        | The only cost that grows directly with each new user; this is what the daily limit and monthly budget control |
| Domain                            | Yearly fee                                                                                                    |

Ways to cover the AI cost later, if usage grows: a donation link, a "bring your own API key"
option for heavy users, or a small fee for extra imports. None of these is needed for launch.

---

## 10. Roadmap

### Phase 0: Hygiene and safety (≈1–2 days, after the trip)

- [ ] Create a new public repo from a scrubbed copy (section 0)
- [ ] Add the licence, community files and CI (section 7)
- **Done when:** CI is green on the public repo and no personal data is in it.

### Phase 1: Trip as data (≈1 week; the largest refactor)

> **Status:** done on the `public-usage` branch (Dec 2026). See
> [`docs/superpowers/plans/2026-12-02-public-usage-1-trip-as-data.md`](superpowers/plans/2026-12-02-public-usage-1-trip-as-data.md).

- [ ] Add `src/lib/trip/schema.ts` (`tripSchema`, types) and `examples/thailand-2026.json`
- [ ] Thread `trip` through `itinerary.ts`, `stays.ts`, `money.ts`, `stats.ts`, `expense.ts`
      (`makeExpenseSchema(trip)`) and `nearby.ts`
- [ ] Replace `LANDED_IN_*` with `zoneTimeline(trip)` from `legs`
- [ ] Add a `TripProvider` context; update every component in the section 2 table
- [ ] Rewrite test factories ([`test/factories.ts`](test/factories.ts)) to build trips; add tests for
      3+ zones, 1 and 4 travellers, a non-INR home currency, and a trip crossing the date line
- **Done when:** the app looks and behaves exactly as it does today, loaded from the JSON fixture,
  all existing tests pass, and a second, different fixture also renders correctly.

### Phase 2: Many trips, shareable links (≈1 week)

> **Status:** done on `public-usage` with Google sign-in and members instead of token links,
> plus Phase 3 as a free paste-from-your-AI import (no server-side AI). See
> [`docs/superpowers/specs/2026-12-02-public-usage-design.md`](superpowers/specs/2026-12-02-public-usage-design.md).

- [ ] `trips` table, `trip_id` on expenses, migrations, `TripStore`
- [ ] `/t/[tripId]` routes, edit/view tokens, per-trip manifest
- [ ] Outbox, SWR and service worker scoped per trip
- [ ] Manual "create trip" form and JSON import (4.3)
- **Done when:** two trips on one deployment never see each other's data, writes without the edit
  token are rejected, and both work offline on the same phone.

### Phase 3: Itinerary import with AI (≈1–2 weeks)

- [ ] `/api/import` with structured-output extraction and streamed progress
- [ ] Normaliser plus unit tests
- [ ] The review screen, with low-confidence fields highlighted and source quotes shown
- [ ] Rate limiting and size caps
- [ ] An eval set of 10+ synthetic itineraries and a scoring script
- **Done when:** the sample itineraries import in under 3 minutes end to end, the eval score is
  recorded, and every wrong field can be fixed on the review screen before the trip is created.

### Phase 4: Public site launch (≈1–2 weeks)

- [ ] Project name, domain, logo; landing page, demo trip, screenshots, a short screen recording
- [ ] Spending cap, rate limits and bot check on import and create (9.1)
- [ ] Privacy policy, terms, "Delete this trip" and automatic deletion after the trip
- [ ] Monitoring for failed imports and API cost
- [ ] Nearby country packs for a few popular destinations, plus the generic fallback
- [ ] Rewritten README and self-host guide; announce
- **Done when:** someone who has never seen the project can open the public site on their phone,
  upload an itinerary and install the trip in under 5 minutes, and a developer can self-host it
  in 15 minutes using only the README.

---

## 11. Later ideas

- **Accounts:** magic-link login, "My trips", inviting members by email, roles
- **Settle up:** who owes whom at the end, with split expenses (equal, by share, by person)
- **Receipts:** take a photo and the expense sheet fills itself in
- **Re-import:** upload a revised itinerary and see a diff before applying it
- **Calendar export:** an `.ics` file of the day plan, including flights in their local zones
- **Notifications:** "Check out by 10:00" and "Taxi in 30 minutes" push reminders (web push on
  installed apps)
- **Live FX rates** for card spends alongside the rate you bought cash at
- **Translations** for the UI, plus local-language Nearby searches
- **Export:** CSV or spreadsheet of expenses, and a printable PDF of the trip

---

## 12. Decisions

**Decided**

| Decision        | Choice                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| When            | After the current trip ends (2 Dec 2026)                                                                         |
| Hosted version? | Yes: a public site anyone can use is the main way in; self-hosting is the alternative for developers (section 9) |

**Still open**

| Decision                                   | Options                                                              | Leaning                                                                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Licence                                    | MIT vs AGPL-3.0                                                      | AGPL-3.0 if you want anyone who runs a modified copy as a public site to share their changes; MIT if you only want the widest possible use |
| Accounts in v1?                            | Token links only, or login from day one                              | Token links; add accounts in a later phase                                                                                                 |
| Who pays for AI imports on the public site | You (with a monthly cap), bring-your-own key, donations, a small fee | A free daily limit under a monthly cap you set; add other options only if usage grows                                                      |
| Project name and domain                    | —                                                                    | Needed before Phase 4                                                                                                                      |
| Storage                                    | Neon only, or any Postgres                                           | Any Postgres through a standard driver; document Neon as the easy path                                                                     |
