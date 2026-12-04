# Public usage, Plan 4 of 5: free itinerary import — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (the owner chose
> Native). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Someone pastes their itinerary into any free AI chat with a prompt the app gives them,
pastes the answer back, and gets a filled-in trip to review and create. Nothing runs on our
server and it costs nothing.

**Architecture:** Four pure modules in `src/lib/import/`, each unit-tested:

- `draft.ts`: a loose `tripDraftSchema` that an AI can fill. Times are local date, time and zone,
  and there are no ISO offsets to compute.
- `prompt.ts`: the copyable prompt (instructions plus the draft's JSON Schema) and a fix-up prompt.
- `parse.ts`: reads a pasted answer (code fences and surrounding chatter allowed) into a draft,
  or into plain-language problems.
- `normalise.ts`: turns a draft into a valid `Trip` plus a "please check" list.

The `/new` page gains a "Paste from your AI" path that feeds the existing `TripEditor`.

**Tech Stack:** Zod 4 (`z.toJSONSchema`), React 19, the existing editor; no new dependencies.

**Spec:** [`docs/superpowers/specs/2026-12-02-public-usage-design.md`](../specs/2026-12-02-public-usage-design.md)
(section 5.5 path A; build stage 4).

## Global Constraints

- **No server-side AI, no paid service.** Parsing and normalising run in the browser.
- **The draft has no fields** for passport numbers, PNRs or booking references, and the prompt
  says not to include them.
- **The model never sets money:** exchange rates, opening balances and wallets come from the
  person. Other currencies start without a rate, and saving stays blocked until one is entered.
- **The normaliser always returns a trip that passes `tripSchema`,** apart from deliberately
  missing rates. It records every guess it makes in the check list.
- **TypeScript:**
  - strict, with no `any`
  - named exports
  - 100-character lines
- **Commits:** imperative titles under 50 characters, ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **An answer wrapped in ```json fences, with a sentence before and after,** still parses. _Task 2._
2. **An answer with an unknown time zone, a missing day place, or days out of order** produces a
   valid trip plus a check note for each fix, and is not rejected. _Task 3._
3. **An overnight journey** (departs 23:30, arrives 06:00 the next day in another zone) gets the
   right instants. _Task 3._
4. **A non-JSON answer** (the AI refused, or asked a question) shows "That doesn't look like the
   trip data" with the fix-up prompt, and doesn't crash. _Task 2._
5. **A huge paste** (over 200 KB) is refused politely before parsing. _Task 2._

---

### Task 1: Draft schema and prompts

- **Files:** `src/lib/import/draft.ts`, `src/lib/import/prompt.ts`, and
  `src/lib/import/prompt.test.ts`
- **Produces:** `tripDraftSchema`, `type TripDraft`, `importPrompt(): string`, and
  `fixUpPrompt(problems: string[]): string`.
- **Tests:**
  - the prompt contains `"days"` from the JSON Schema
  - it says "only one JSON object"
  - it mentions not including passport or booking numbers
  - `fixUpPrompt(['Day 2: date — …'])` contains that line

### Task 2: Reading the pasted answer

- **Files:** `src/lib/import/parse.ts` and `src/lib/import/parse.test.ts`
- **Produces:** `parseAiAnswer(text): { ok: true; draft: TripDraft } | { ok: false; problems: string[] }`
- **Tests:** Review Focus 1, 4 and 5, plus a schema error named in plain words.

### Task 3: From draft to trip

- **Files:** `src/lib/import/normalise.ts` and `src/lib/import/normalise.test.ts`
- **Produces:** `draftToTrip(draft, fallback: { homeTimeZone; homeCurrency; travellerName }): { trip: Trip; checks: string[] }`
- **Tests:** Review Focus 2 and 3, plus:
  - the result passes `tripSchema` once rates are filled
  - every non-home currency has no rate (NaN), with a check note

### Task 4: Paste path on /new

- **Files:**
  - `src/components/editor/new-trip.tsx`
  - `src/components/editor/paste-import.tsx`
  - `src/components/editor/paste-import.test.tsx`
- **What it does:**
  - **Two choices:** "Paste from your AI" (the default) and "Start blank".
  - **Paste path:**
    1. **Copy prompt** (clipboard).
    2. A textarea for the AI's answer.
    3. **Read it**: shows problems plus a **Copy fix-up prompt**, or opens `TripEditor`, with the
       check list shown above it.
- **Tests:**
  - pasting a valid answer opens the editor with the trip name and check notes
  - a bad answer shows problems and the fix-up button
