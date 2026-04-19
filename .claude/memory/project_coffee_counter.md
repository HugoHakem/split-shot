---
name: coffee-counter project context
description: Architecture and design decisions for the CoffeeCounter Astro app
type: project
---

CoffeeCounter is a mobile-first Astro SSR app for scientists to track shared coffee consumption.

**Why:** Scientists at EBI share a coffee machine and buy beans together — they need to log consumption, vote on beans, and split costs fairly.

**Stack:** Astro (SSR, Netlify adapter), React islands, Tailwind CSS v4, Supabase (DB + Magic Link auth), deployed to Netlify.

**Design system:** "Dark Espresso Lab" aesthetic
- Fonts: Fraunces (display), Outfit (body), IBM Plex Mono (data)
- Palette: espresso dark bg (#0A0705), warm amber accent (#C47820), cream text (#F0DCC8)
- Subtle grain texture overlay
- Bottom navigation (4 tabs: Home, Beans, Rankings, Profile)

**Auth: Magic Link — @ebi.ac.uk only**
- Domain validated server-side in `/auth/signin` before calling `signInWithOtp`
- Callback uses `exchangeCodeForSession(code)` — PKCE flow (NOT `verifyOtp`); this was a key bug fix
- `otp_pending` cookie (55 min) prevents re-sending while a link is still valid; `force=1` param bypasses it
- Sessions persist via `httpOnly` cookies: access token 1h, refresh token 60 days
- Profile auto-created on first sign-up; username defaults to email local-part (e.g. `hakem`)
- No GitHub OAuth — email only

**Key files:**
- `src/lib/supabase.ts` — server-side Supabase client (uses @supabase/ssr)
- `src/lib/supabase.client.ts` — browser Supabase client singleton
- `src/middleware.ts` — auth middleware, attaches session/user to Astro.locals
- `src/types.ts` — shared TypeScript interfaces
- `supabase/migrations/001_initial.sql` — full DB schema + RLS policies (already applied via MCP)

**Pages:**
- `/` — Home: big coffee log button + today's activity feed
- `/beans` — Bean library: cards with star ratings, add modal
- `/leaderboard` — Rankings + cost split (proportional by consumption)
- `/profile` — User stats + sign out
- `/auth/signin` — Email form (POST handler, domain check, otp_pending cookie)
- `/auth/verify` — "Check your inbox" + Resend button
- `/auth/callback` — PKCE exchange (`exchangeCodeForSession`)
- `/auth/signout` — Clears session

**API routes:**
- `POST /api/coffee/log` — log a coffee (auth required)
- `POST /api/beans/add` — add a bean bag (auth required)
- `POST /api/beans/vote` — upsert a bean vote (auth required)

**DB tables:** profiles, bean_bags, coffee_logs, bean_votes (all applied, RLS enabled)

**How to apply:** Reference when extending features or debugging auth/data flows.
