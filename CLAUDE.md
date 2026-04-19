# CoffeeCounter — CLAUDE.md

Mobile-first Astro SSR app for scientists to track shared coffee consumption, vote on beans, and split costs.

## Tech Stack

- **Astro** (`output: 'server'`) with Netlify adapter for SSR
- **React** islands (`client:load`) for interactive components
- **Tailwind CSS v4** via `@tailwindcss/vite` — no `tailwind.config.js`, configure in CSS
- **Supabase** for PostgreSQL database + GitHub OAuth
- **pnpm** as package manager

## Project Structure

```
src/
  components/       # React islands
  layouts/          # Layout.astro — shell with top bar + bottom nav
  lib/
    supabase.ts     # Server-side Supabase client (cookie-based, @supabase/ssr)
    supabase.client.ts  # Browser Supabase singleton
  middleware.ts     # Attaches session/user/supabase to Astro.locals
  pages/
    index.astro     # Home — log coffee + activity feed
    beans.astro     # Bean library — cards with star voting + add modal
    leaderboard.astro  # Rankings + cost split
    profile.astro   # User stats + sign out
    auth/           # signin → callback → signout (GitHub OAuth PKCE flow)
    api/            # REST endpoints (auth-gated)
  styles/global.css # Design system: tokens, animations, component styles
  types.ts          # Shared TypeScript interfaces
supabase/
  migrations/001_initial.sql  # Full schema + RLS + auto-profile trigger
```

## Auth Flow

GitHub OAuth via Supabase PKCE:
1. `GET /auth/signin` → Supabase redirects to GitHub
2. GitHub → `GET /auth/callback?code=...` → `exchangeCodeForSession` → redirect `/`
3. Middleware runs on every request: reads session cookie, populates `Astro.locals`

Access in `.astro` files: `const { session, user, supabase } = Astro.locals`

## Database

Tables: `profiles`, `bean_bags`, `coffee_logs`, `bean_votes`

All tables have RLS enabled. Reads are public; writes require `auth.uid()`.
A trigger auto-creates a `profiles` row on GitHub sign-up.

Cost split formula: `user_cups / total_cups × total_bean_spend`

## Design System — "Dark Espresso Lab"

Defined in `src/styles/global.css` using Tailwind v4 `@theme {}`.

| Token | Value | Usage |
|-------|-------|-------|
| `--color-bg` | `#0A0705` | Page background |
| `--color-surface` | `#160E08` | Cards |
| `--color-surface2` | `#211408` | Elevated surfaces / modals |
| `--color-accent` | `#C47820` | Primary amber accent |
| `--color-cream` | `#F0DCC8` | Primary text |
| `--color-cream2` | `#B89070` | Secondary text |
| `--color-cream3` | `#7A5A3A` | Muted text / labels |
| `--color-border` | `#422610` | Borders |

**Fonts:** `Fraunces` (display headings) · `Outfit` (body) · `IBM Plex Mono` (data/numbers)

**Key CSS classes:** `.coffee-btn`, `.modal-backdrop`, `.modal-sheet`, `.toast`, `.bottom-nav`, `.nav-item`, `.skeleton`, `.animate-fade-up`, `.animate-scale-in`, `.animate-slide-up`

## API Routes

All routes live under `src/pages/api/` and use `Astro.locals.session` for auth.

| Route | Method | Body |
|-------|--------|------|
| `/api/coffee/log` | POST | — |
| `/api/beans/add` | POST | `{ name, roaster?, origin?, weight_grams, price_cents, notes? }` |
| `/api/beans/vote` | POST | `{ bean_bag_id, rating }` (1–5, upserts) |

## Dev Commands

```bash
pnpm dev       # local dev server
pnpm build     # SSR build → dist/
pnpm preview   # preview the build
```

## Supabase Setup Checklist

1. Run `supabase/migrations/001_initial.sql` in the Supabase SQL editor
2. Enable GitHub provider in Supabase → Authentication → Providers
3. Set callback URL in GitHub OAuth app: `https://<project>.supabase.co/auth/v1/callback`
4. Env vars in `.env`: `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`
