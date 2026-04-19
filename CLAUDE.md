# CoffeeCounter — CLAUDE.md

Mobile-first Astro SSR app for scientists to track shared coffee consumption, vote on beans, and split costs.

## Tech Stack

- **Astro** (`output: 'server'`) with Netlify adapter for SSR
- **React** islands (`client:load`) for interactive components
- **Tailwind CSS v4** via `@tailwindcss/vite` — no `tailwind.config.js`, configure in CSS
- **Supabase** for PostgreSQL database + Magic Link email auth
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
    auth/
      signin.astro    # Email form — validates @ebi.ac.uk, sends magic link
      verify.astro    # "Check your inbox" screen + Resend option
      callback.astro  # Exchanges PKCE code for session (exchangeCodeForSession)
      signout.astro   # Clears session, redirects to /
    api/            # REST endpoints (auth-gated)
  styles/global.css # Design system: tokens, animations, component styles
  types.ts          # Shared TypeScript interfaces
supabase/
  migrations/001_initial.sql  # Full schema + RLS + auto-profile trigger
```

## Auth Flow

Passwordless Magic Link via Supabase, restricted to `@ebi.ac.uk` domain:

1. `POST /auth/signin` — validates email domain server-side, calls `signInWithOtp`, sets `otp_pending` cookie (55 min), redirects to `/auth/verify`
2. User clicks link in email → Supabase redirects to `GET /auth/callback?code=...`
3. `/auth/callback` calls `exchangeCodeForSession(code)` (PKCE), clears `otp_pending` cookie, redirects to `/`
4. Middleware runs on every request: reads session cookie, populates `Astro.locals`

**Rate-limit guard:** if `otp_pending` cookie matches the submitted email, the sign-in page skips re-sending and shows the verify screen immediately. A "Resend" button posts `force=1` to bypass this.

**Session persistence:** access token (1 h) + refresh token (60 days), both as `httpOnly` cookies. The middleware refreshes silently on each request — users rarely need to re-authenticate.

Access in `.astro` files: `const { session, user, supabase } = Astro.locals`

## Database

Tables: `profiles`, `bean_bags`, `coffee_logs`, `bean_votes`

All tables have RLS enabled. Reads are public; writes require `auth.uid()`.
A trigger auto-creates a `profiles` row on sign-up, using the email local-part as the default username (e.g. `hakem` from `hakem@ebi.ac.uk`).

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

1. ~~Run `supabase/migrations/001_initial.sql`~~ — already applied via MCP
2. In Supabase Dashboard → **Authentication → Providers → Email**: enable Email provider + Confirm email
3. No GitHub OAuth app needed — magic link only
4. Env vars in `.env`: `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`
5. For Netlify: add the same env vars in Site settings + add `https://<your-app>.netlify.app/auth/callback` to Supabase → Authentication → URL Configuration → Redirect URLs
