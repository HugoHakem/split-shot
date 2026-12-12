---
title: "Contributing"
description: "Set up a development copy, run the checks, and send a pull request."
---

Thanks for helping. Bug reports, ideas and pull requests are all welcome; for anything large, open an issue first so we can agree on the approach.

## Set up

Requirements: Node 24+, [pnpm](https://pnpm.io) 10, and a Docker-compatible engine for the local database ([Colima](https://github.com/abiosoft/colima), OrbStack or Docker).

```sh
pnpm install
pnpm db:start        # local Supabase: database, auth, test mailbox
```

Create `.env.local` with the values `pnpm db:start` prints:

```sh
PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
```

```sh
pnpm dev             # http://localhost:5173
```

Emails (sign-in codes) land in the local mailbox at http://127.0.0.1:54324.

Using [Claude Code](https://claude.com/claude-code)? The repository comes set up for it: `CLAUDE.md` has the project rules, `.mcp.json` the Svelte docs server and your local database, and `.claude/` a few skills and plugins. Put anything personal in `.claude/settings.local.json`, which is not committed.

## Commands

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
| `pnpm docs:dev`             | These docs, locally                                          |
| `pnpm media`                | Re-record the app tour and screenshots (landing page, README, these docs); needs `ffmpeg` and, once, `pnpm exec playwright install ffmpeg` |

## Before you open a pull request

```sh
pnpm check && pnpm lint && pnpm test && pnpm build
pnpm test:db         # if you touched the database
```

- **Database changes**: until the first release, `supabase/migrations/0001_init.sql` is edited in place; after it, every change is a new numbered migration. Run `pnpm db:reset`, then `pnpm db:types` to regenerate `src/lib/database.types.ts`, and add or update a pgTAP test in `supabase/tests/`.
- **One change per pull request**, with a short description of what and why.

## Conventions

- **Svelte 5 runes only**; imports use `#lib/…` with the file extension; internal links go through `resolve()` from `$app/paths`.
- **Money**: integer cents. Balances are always computed from the ledger, never stored; corrections are reversing entries. Every change goes through a `security definer` function that checks permissions and writes the audit trail; tables are read-only for users.
- **Design**: colours come from the `--c-*` tokens in `src/routes/layout.css` (never hard-coded hex in markup, except the cup illustration's coffee and milk). Touch targets are at least 44 px. Every animation respects `prefers-reduced-motion`.
- **Copy**: plain, friendly British English. Say what happens, not how it's implemented.

See [How it's built](../architecture/) for how the pieces fit together, and [the plan](https://github.com/HugoHakem/split-shot/blob/main/notes/PLAN.md) for the decisions behind them.
