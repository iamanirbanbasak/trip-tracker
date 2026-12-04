# Contributing to Trip Spends

Thanks for helping! Every change comes in as a **pull request**, and the maintainer reviews and
merges it. Nobody pushes to `main` directly.

## How to make a change

1. **Fork** the repo and create a branch: `git checkout -b fix-short-name`.
2. Set up locally (see the README's _Getting started_). Use a free Neon **branch**, or set
   `DEV_AUTH_EMAIL`, and never point at anyone's production database.
3. Make the change **with tests**. Write the failing test first where you can.
4. Check it all passes:
   ```bash
   npm run format && npm run lint && npm run typecheck && npm test && npm run build
   ```
5. Open a pull request against `main` and fill in the template. Automatic checks run the same
   four commands; a pull request can only be merged once they pass and the maintainer approves.

## Good first contributions

- **Nearby tips for your country** in `src/lib/nearby/packs.ts`.
- **Emergency numbers** in `src/lib/world/emergency.ts`. Because a wrong number is dangerous,
  link an **official source** (a government or emergency-service page) in the pull request.
- **Currency for a country** missing from `src/lib/world/currency.ts`.
- Clearer wording anywhere in the app.

## Ground rules

- **No personal data.** Use made-up names, hotels, phone numbers and booking codes in examples
  and tests. A test checks tracked files for known personal data.
- **Keep it free to run.** No paid services or APIs; no server-side AI.
- **Style:** TypeScript strict (no `any`), named exports, `catch (error: unknown)`, Prettier
  (`npx prettier --write`), lines up to 100 characters, plain sentences in the UI.
- **Small pull requests** with an imperative title ("Add Nearby tips for Japan").

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE)
and that you'll follow the [Code of Conduct](CODE_OF_CONDUCT.md).
