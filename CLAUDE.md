# Split Shot — CLAUDE.md

Open-source, mobile-first app for a lab's shared coffee: log shots, top up a pot run by a treasurer, split each bag of beans fairly. This is the v2 rewrite (branch `v2`); the old Astro app is tagged `v1-astro`.

**The plan is the source of truth for scope and decisions:** `docs/REWRITE_PLAN.md`. Brainstorm notes: `docs/brainstorm-2026-12.md`.

## Stack

- **SvelteKit 3 + Svelte 5 (runes only)**, built as a static SPA with `@sveltejs/adapter-static` (`fallback: '200.html'`). Root layout sets `ssr = false`; only the landing page (`src/routes/+page.ts`) is prerendered.
- **PWA** via `@vite-pwa/sveltekit` 2 (`withPwa` wraps the SvelteKit plugin in `vite.config.ts`).
- **Tailwind CSS 4** via `@tailwindcss/vite`; tokens in `src/routes/layout.css`.
- **Supabase** (Postgres + RLS + auth) through `@supabase/supabase-js` in the browser. No server code of our own.
- **pnpm**, Node ≥ 22.17. Netlify config in `netlify.toml`.

## SvelteKit 3 specifics (differs from older docs)

- Config lives in `vite.config.ts` (no `svelte.config.js`).
- Import app code with `#lib/...` **including the file extension**: `import { auth } from '#lib/session.svelte.js'`.
- Environment variables are declared in `src/env.ts` with `defineEnvVars` and imported from `$app/env/public`. `$env/*` and `$app/environment` are deprecated.
- Internal links and `goto` must use `resolve()` from `$app/paths` with a route ID, e.g. `resolve('/(app)/cup')` (enforced by eslint).
- Use the Svelte MCP server (`svelte-autofixer`, docs) for any Svelte code.

## Structure

```
src/
  env.ts                 # declared env vars (PUBLIC_SUPABASE_URL, PUBLIC_SUPABASE_PUBLISHABLE_KEY)
  lib/
    supabase.ts          # browser Supabase client
    session.svelte.ts    # reactive auth state (auth.session, auth.ready)
    components/          # Cup (animated pour), TabBar
  routes/
    +page.svelte         # landing (prerendered)
    (app)/               # signed-in shell: header + tab bar
      cup/ bags/ league/
    join/[code]/         # invite link
static/                  # icon.svg (placeholder), _redirects (SPA fallback)
supabase/                # migrations (v2 starts from a single 0001_init.sql)
```

## Design system — "Crema"

Tokens are `--c-*` custom properties in `src/routes/layout.css` (dark default, light via `prefers-color-scheme` or `data-theme`), mapped to Tailwind colours (`bg-bg`, `bg-surface`, `bg-surface2`, `border-line`, `text-text`, `text-muted`, `bg-accent`, `text-accent-text`, `text-on-accent`, `bg-porcelain`, `bg-saucer`, `text-warn`).

- Never hard-code hex colours in markup or inline styles: use the Tailwind token classes or `var(--c-*)`. (Exception: the fixed coffee/crema colours inside the Cup illustration.)
- Fonts (self-hosted via Fontsource): **Bricolage Grotesque** (`font-display`, big numbers and headings), **Inter** (body).
- Animations must respect `prefers-reduced-motion`. Touch targets ≥ 44 px.
- Reference designs: Claude Design canvas "Coffee split app screens" (pages *v2 · Crema* and *v3 · Pot & motion*).

## Data and money rules

- Balances are always derived from the ledger, never stored; corrections are reversing entries.
- Shots: single = 1 unit, double = 2 units; milk is a flag.
- Money follows Spliit's model: entries with a payer and a split by shares; the pot is a participant. Details in the plan, §4.

## Commands

```bash
pnpm dev        # dev server
pnpm check      # svelte-check (types)
pnpm lint       # prettier --check + eslint
pnpm format     # prettier --write (docs/, .claude/, CLAUDE.md are ignored)
pnpm test       # vitest
pnpm build      # static build → build/
pnpm preview    # serve the build
```

Run `pnpm check && pnpm lint && pnpm test && pnpm build` before committing.
