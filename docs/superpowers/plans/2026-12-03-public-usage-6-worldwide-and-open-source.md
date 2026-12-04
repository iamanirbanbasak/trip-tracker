# Public usage, Plan 6: worldwide-ready and open source — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native).

**Goal:** The app works properly for travellers from and in any country. The repo is ready to be
made public, with contributions arriving as pull requests that the owner reviews and merges.

**Owner's decisions (3 Dec 2026):**

- Licence: MIT.
- Open up **this** repo rather than a new one, with a **fresh history**: one clean first commit,
  and the old history kept in a private backup.
- The real Thailand trip file stays **private, off GitHub**.
- Commits keep the owner's Gmail.
- Emergency numbers: a checked list plus a safe fallback.

## Global Constraints

- No personal data in any tracked file. That covers travellers' real names, hotels, phone numbers,
  flight numbers, booking references, the live URL and email addresses. A test enforces it.
- Emergency numbers are only included when a source confirms them. Every other country gets the
  fallback: "your local emergency number; 112 works from most mobile phones" plus Maps searches.
- No force-push, no change to repository visibility, and no branch-protection change until the
  owner says "go".
- Zero cost; `npm run lint && npm run typecheck && npm test` stays green.

## Tasks

1. **Money and locale for any country.**
   - Digit grouping follows the currency: the Indian style (1,23,456) only for INR, the
     international style (123,456) for everything else.
   - Decimal places follow the currency (JPY, KRW and VND have none).
   - A new trip's home currency defaults from the browser's region, falling back to USD.
   - `lang="en"`, and the app icon is no longer tied to one currency.
2. **Nearby in any country.**
   - Days get an optional `countryCode` in the trip schema, the editor and the import.
   - Nearby uses the country of today's day, falling back to the trip's first country.
   - A world emergency table (`src/lib/world/emergency.ts`) feeds the packs; Thailand keeps its
     extra tips.
3. **No personal data in the repo.**
   - Move the real trip file, its legacy constants and the export script to `private/`
     (git-ignored).
   - Tests use a fictional sample trip with the same shape, `examples/sample-bangkok.json`, with
     fictional people, hotels, phones and flights.
   - The migration CLI takes `--trip <file>` and has no personal defaults.
   - Scrub the README and docs, and add a guard test that rejects personal data.
4. **Open-source files.**
   - `LICENSE` (MIT), a general README, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`
   - `.github/`: a CI workflow, a pull-request template, issue templates, `CODEOWNERS` and
     Dependabot
5. **On "go"** (after the owner's go-live database steps):
   - back up the full history to a private bundle
   - make one clean commit of the final tree on `main`, and force-push
   - make the repo public
   - protect `main`: changes only by pull request, CI must pass, and owner review via CODEOWNERS
   - set Vercel's fork-PR protection
