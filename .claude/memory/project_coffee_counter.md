---
name: coffee-counter project context
description: Architecture and design decisions for the CoffeeCounter Astro app
type: project
---

CoffeeCounter is a mobile-first Astro SSR app for scientists to track shared coffee consumption.

**Why:** Scientists share a coffee machine and buy beans together — they need to log consumption, vote on beans, and split costs fairly.

**Stack:** Astro (SSR, Netlify adapter), React islands, Tailwind CSS v4, Supabase (DB + GitHub OAuth), deployed to Netlify.

**Design system:** "Dark Espresso Lab" aesthetic
- Fonts: Fraunces (display), Outfit (body), IBM Plex Mono (data)
- Palette: espresso dark bg (#0A0705), warm amber accent (#C47820), cream text (#F0DCC8)
- Subtle grain texture overlay
- Bottom navigation (4 tabs: Home, Beans, Rankings, Profile)

**Key files:**
- `src/lib/supabase.ts` — server-side Supabase client (uses @supabase/ssr)
- `src/lib/supabase.client.ts` — browser Supabase client singleton
- `src/middleware.ts` — auth middleware, attaches session/user to Astro.locals
- `src/types.ts` — shared TypeScript interfaces
- `supabase/migrations/001_initial.sql` — full DB schema + RLS policies

**Pages:**
- `/` — Home: big coffee log button + today's activity feed
- `/beans` — Bean library: cards with star ratings, add modal
- `/leaderboard` — Rankings + cost split (proportional by consumption)
- `/profile` — User stats + sign out
- `/auth/signin|callback|signout` — GitHub OAuth flow

**API routes:**
- `POST /api/coffee/log` — log a coffee (auth required)
- `POST /api/beans/add` — add a bean bag (auth required)
- `POST /api/beans/vote` — upsert a bean vote (auth required)

**DB tables:** profiles, bean_bags, coffee_logs, bean_votes

**How to apply:** Reference when extending features or debugging auth/data flows.
