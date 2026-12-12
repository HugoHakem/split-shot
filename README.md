<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/wordmark-dark.svg" />
    <img src=".github/assets/wordmark-light.svg" alt="Split Shot" width="320" />
  </picture>
</h1>

<p align="center">
  <a href="https://github.com/HugoHakem/split-shot/actions/workflows/ci.yml"><img src="https://github.com/HugoHakem/split-shot/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="License: AGPL-3.0" /></a>
  <a href="https://github.com/HugoHakem/split-shot/stargazers"><img src="https://img.shields.io/github/stars/HugoHakem/split-shot?style=flat" alt="GitHub stars" /></a>
</p>

**Shared coffee, fairly split.** Tap the cup for every coffee, top up a shared pot now and then, and when a bag of beans runs out everyone pays for what they drank.

Split Shot is a small, open-source web app you install on your phone's home screen. Each group (a lab, an office, a flat, a club) runs its own pot, looked after by one person. It began as one research lab's coffee counter.

## Run your own

Create a free [Supabase](https://supabase.com) project and apply the database setup, then deploy the app:

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/HugoHakem/split-shot)

The [step-by-step guide](https://hugohakem.github.io/split-shot/self-hosting/) takes about 15 minutes. Any static host works too.

> **Status:** v2 rewrite on the `v2` branch, getting ready for a first release. See [notes/PLAN.md](notes/PLAN.md). The previous Astro version is tagged `v1-astro`.

## Features

- **The cup**: log a single or a double with one tap, and milk as its own tap, with a pour animation and latte art.
- **No accounts needed**: join from an invite link and pick a name; add an email only if you want to sign in on another phone.
- **The shelf**: beans and milk in use, each with its price and who paid. While open, the cost per coffee is estimated; when finished, the price is split by what each person logged.
- **The pot**: top up by PayPal or however your group agrees; the person running the pot confirms it. Balances are always worked out from the full history.
- **League**: who drank the most this month, plus a few friendly awards.
- **Several groups**: your office and a tea club, say, switched from the group name.
- **Installable** on iPhone and Android, light and dark themes.

## Documentation

The developer docs live at **[hugohakem.github.io/split-shot](https://hugohakem.github.io/split-shot/)** (source in [`docs/`](docs/src/content/docs/)):

- **Using it**: the in-app [Guide](src/routes/guide/+page.svelte) (`/guide`).
- **Running your own**: [Run your own](https://hugohakem.github.io/split-shot/self-hosting/), with the one-click Netlify deploy; then [Configuration](https://hugohakem.github.io/split-shot/configuration/) and [Upgrading](https://hugohakem.github.io/split-shot/upgrading/).
- **How it's built**: [How it's built](https://hugohakem.github.io/split-shot/architecture/).
- **Contributing**: [Contributing](https://hugohakem.github.io/split-shot/contributing/).

## Stack

- [SvelteKit](https://svelte.dev/docs/kit) 3 + Svelte 5, built as a static single-page app and PWA
- [Tailwind CSS](https://tailwindcss.com) 4
- [Supabase](https://supabase.com): Postgres with row-level security, and sign-in
- [Netlify](https://www.netlify.com) for hosting (any static host works)

## Run locally

Requirements: Node 24+, [pnpm](https://pnpm.io) 10, and a Docker-compatible engine for the local database (e.g. [Colima](https://github.com/abiosoft/colima) or Docker).

```sh
pnpm install
pnpm db:start             # local Supabase (database, auth, test mailbox)
```

Then create `.env.local` with the `API_URL` and `PUBLISHABLE_KEY` that `pnpm db:start` prints:

```sh
PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
```

```sh
pnpm dev                  # http://localhost:5173
```

Sign-in codes sent by email land in the local test mailbox at http://127.0.0.1:54324.

| Command                     | What it does                                                 |
| --------------------------- | ------------------------------------------------------------ |
| `pnpm dev`                  | Development server                                           |
| `pnpm check`                | Type check                                                   |
| `pnpm lint`                 | Formatting and lint checks                                   |
| `pnpm format`               | Format the code                                              |
| `pnpm test`                 | Unit tests                                                   |
| `pnpm test:e2e`             | End-to-end tests (Playwright, phone-sized screen)            |
| `pnpm build`                | Production build into `build/`                               |
| `pnpm preview`              | Serve the production build locally                           |
| `pnpm db:start` / `db:stop` | Start or stop the local Supabase                             |
| `pnpm db:reset`             | Recreate the local database from `supabase/migrations/`      |
| `pnpm test:db`              | Database tests (pgTAP)                                       |
| `pnpm db:types`             | Regenerate `src/lib/database.types.ts` after a schema change |

## License

Copyright © 2026 Hugo Hakem.

The code is free software under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-only). You may use, change and share it, including for a fee, as long as you pass on the same freedoms: if you run a modified version that other people use, over the web too, you must offer them its source code under the same licence.

### Name and visuals

The AGPL covers the code, not the brand. The **Split Shot** name, the wordmark, the app icon, the drawings of the opening animation and the latte art are reserved: all rights reserved, and no trademark rights are granted (AGPL section 7e).

- **Fine without asking:** running Split Shot, as it is or modified, for your own group; saying your app is based on Split Shot, with a link here.
- **Rename and redraw:** if you offer a modified version to people outside your group, or use it commercially, give it another name and replace the wordmark, icon, opening drawings and latte art.
- **Anything else** (a partnership, a hosted offer under this name): [open an issue](https://github.com/HugoHakem/split-shot/issues) to ask.
