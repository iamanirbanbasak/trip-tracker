<div align="center">

# 🧳 Trip Spends

**Your itinerary, tonight's stay and one shared expense list for everyone on the trip.
Works offline, in any country, on any phone.**

**[Try it at trip.wardenlabs.in](https://trip.wardenlabs.in)**: free, sign in with Google.

</div>

Trip Spends is a free, open-source web app for travelling together. Bring in your itinerary
(paste it into any AI chat with the prompt the app gives you, or type it in), invite your
companions by Gmail, and everyone sees the day plan and logs spending on their own phone,
with or without signal.

## ✨ What it does

|                             |                                                                                                                                                             |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 🗓️ **Day plan**             | Every day on a timeline, with the current item marked and a live countdown to what's next, even across midnight and time zones.                             |
| 🛏️ **Tonight's stay**       | Hotel, night _n_ of _m_, check-in and check-out, warnings, **Open in Maps** and **Call**. Overnight flights and trains show up too.                         |
| 🕰️ **Two clocks**           | Times follow where you actually are, switching when each flight lands, with your home clock alongside.                                                      |
| ➕ **Expenses**             | Any currency, which pocket it came from, a category and a note, converted at the rate _you_ bought at.                                                      |
| 📊 **Summary**              | Total spent, cash left in each pocket, spend by category and by day, and who paid.                                                                          |
| 👥 **Shared, private**      | Sign in with Google and invite companions by Gmail. Nobody else can see your trip.                                                                          |
| 📴 **Works without signal** | The app opens in airplane mode; changes are kept on the phone and synced later.                                                                             |
| 📍 **Nearby**               | One tap to Google Maps for food, ATMs, pharmacies, toilets, hospitals and police near you, plus checked emergency numbers for the country you're in.        |
| 🤖 **Free import**          | Paste a prompt and your itinerary into ChatGPT, Gemini, Claude or any AI chat, paste the answer back, check it, done. Nothing is sent to an AI by this app. |

## 🚀 Getting started

```bash
npm install
cp .env.example .env.local   # then fill it in (see below)
npm run db:migrate           # creates the sign-in and trip tables
npm run dev                  # http://localhost:3000
```

Use a [Neon](https://neon.tech) branch (free) for local work. Before Google sign-in is set up,
`DEV_AUTH_EMAIL` lets you act as a signed-in user locally.

### ⚙️ Environment variables

| Variable                                   | Required | What it is                                                            |
| ------------------------------------------ | -------- | --------------------------------------------------------------------- |
| `DATABASE_URL`                             | yes      | Postgres connection string (Neon works; `POSTGRES_URL` also works).   |
| `BETTER_AUTH_SECRET`                       | yes      | A long random string that signs sessions (`openssl rand -base64 32`). |
| `BETTER_AUTH_URL`                          | yes      | The site's address, e.g. `https://your-app.vercel.app`.               |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | yes      | Google OAuth client for "Continue with Google".                       |
| `CONTACT_EMAIL`                            | no       | Shown on `/privacy` for data and deletion requests.                   |
| `DEV_AUTH_EMAIL`                           | no       | Local only: act as this user without Google. Ignored in production.   |

## 🌍 Deploy your own (free, about 30 minutes)

Everything below is on free plans. Do the steps in this order.

1. **Google sign-in.**
   1. In [Google Cloud Console](https://console.cloud.google.com/), create a project.
   2. Set up the _OAuth consent screen_: External, with the app name and your email.
   3. On _Branding_, set the homepage to `https://<your-site>`, the privacy policy to
      `https://<your-site>/privacy`, and add `<your-site>` as an authorised domain. Google won't
      publish without them.
   4. **Publish the app** (OAuth consent screen → _Publish app_). While it says "Testing", only
      listed test users can sign in and everyone else gets "Access blocked". Publishing needs no
      review for the basic profile and email scopes this app uses. If you'd rather stay in
      Testing, add every traveller's Gmail address as a test user.
   5. Create _Credentials → OAuth client ID → Web application_.
   6. Add these authorised redirect URIs:
      - `http://localhost:3000/api/auth/callback/google`
      - `https://<your-site>/api/auth/callback/google`
   7. Copy the client ID and secret.
2. **Database.** Create a free [Neon](https://neon.tech) project. Put its connection string in
   `DATABASE_URL`.
3. **Tables.** With `.env.local` filled in (see the table above), run `npm run db:migrate`.
4. **Vercel.** Import the repo at [vercel.com/new](https://vercel.com/new), add every variable
   from the table above (with your site's address as `BETTER_AUTH_URL`), and deploy. In _Settings
   → Git_, keep **fork protection** on, so pull requests from forks never get your secrets.
5. **Phones.** Open the site, sign in with Google, start a trip, and use _Share → Add to Home
   Screen_.

### Upgrading from the single-trip version

If your database was made by the old single-trip version of this app, its expenses have no
trip yet. Back up first (a Neon branch), then:

```bash
npm run db:migrate   # stops before making trip_id required: expected
npm run trip:migrate-legacy -- --trip <trip.json> --owner <Gmail> --owner-person <id>   # dry run
npm run trip:migrate-legacy -- --trip <trip.json> --owner <Gmail> --owner-person <id> --apply
npm run db:migrate   # finishes
```

Add `--member <Gmail> --member-person <id>` for a companion. Rehearse on a Neon branch first,
and never run `npm run dev` against your production database.

---

## 🏗️ How it works

```mermaid
flowchart LR
    P["📱 Phones<br/>home-screen web app"] -- HTTPS --> UI["Next.js App Router<br/>React · shadcn/ui"]
    UI -. "SWR + offline outbox" .-> API["Route handlers<br/>/api/trips/…"]
    API -- "membership check on every call" --> DB[("Postgres<br/>trips · members · expenses<br/>Better Auth tables")]
    P -. "your own AI chat (copy and paste)" .-> AI["ChatGPT / Gemini / Claude…"]
```

- **A trip is one validated document** (`src/lib/trip/schema.ts`): days, plan items, journeys,
  stays, travellers, currencies, pockets, categories. Everything in the UI is computed from it.
- **Every API call and page checks membership** (`src/lib/server/access.ts`). A non-member gets
  "not found", so a trip id reveals nothing.
- **Offline first:** a service worker keeps the app shell and each trip page; an outbox keeps
  changes on the phone, keyed by user and trip, and sends them when there's signal.
- **Import without a server-side AI:** `src/lib/import/` holds the prompt, the reader for the
  pasted answer and the normaliser that turns it into a trip plus a "please check" list.

### Project structure

```text
├── examples/                # fictional sample trips (used by the tests)
├── migrations/              # SQL migrations (npm run db:migrate)
├── public/sw.js             # offline service worker
├── scripts/                 # db:migrate, trip:migrate-legacy
├── src/
│   ├── app/                 # pages: /login, /, /new, /trips, /t/[id], /t/[id]/settings; API routes
│   ├── components/          # trip app, editor, settings, shadcn/ui primitives
│   ├── hooks/               # expenses (SWR + outbox), logger, clock, location
│   └── lib/
│       ├── trip/            # schema, defaults, problems, lookups
│       ├── import/          # free AI import: draft, prompt, parse, normalise
│       ├── world/           # currencies by country, emergency numbers
│       ├── nearby/          # Google Maps shortcuts and country packs
│       └── server/          # auth, sessions, access, stores, migrations
└── test/                    # PGlite test database, fixtures, factories
```

## 🧪 Testing

```bash
npm test             # Vitest; an in-process Postgres (PGlite), no credentials needed
npm run lint
npm run typecheck
npm run build
```

The same four run automatically on every pull request.

## 🤝 Contributing

Contributions are welcome, through pull requests only: see [CONTRIBUTING.md](CONTRIBUTING.md).
Adding Nearby tips or checked emergency numbers for your country is a great first change.

## 🔐 Security and privacy

- Sign-in is with Google (Better Auth). Every page and API call checks membership.
- Signing out wipes that person's cached trips from the phone.
- All SQL is parameterised, and every trip and expense is validated with Zod.
- Itineraries never pass through a server-side AI; the import runs in the browser.
- Found a vulnerability? Please follow [SECURITY.md](SECURITY.md) and don't open a public issue.

## 📄 Licence

[MIT](LICENSE).
