---
name: coffee-counter project context
description: Full architecture, design system, features, DB schema, and dev setup for CoffeeCounter — current as of 2026-05-01
type: project
---

CoffeeCounter is a mobile-first Astro SSR app for scientists at EBI to track shared coffee consumption, vote on beans, and split costs fairly.

**Why:** A group of scientists share a machine and buy bags together. They need: a tap-to-log interface, bean voting, cost splitting proportional to consumption, and to know when a bag is running low or finished.

---

## Stack

- **Astro** (`output: 'server'`) with Netlify adapter for SSR
- **React** islands (`client:load`) for interactive components
- **Tailwind CSS v4** via `@tailwindcss/vite` — configured in CSS, no `tailwind.config.js`
- **Supabase** — PostgreSQL + Magic Link email auth
- **pnpm** as package manager
- Deployed to **Netlify**

---

## Auth — Magic Link, @ebi.ac.uk only

1. `POST /auth/signin` — validates domain server-side, calls `signInWithOtp`, sets `otp_pending` cookie (55 min), redirects to `/auth/verify`
2. User clicks email link → Supabase redirects to `GET /auth/callback?code=...`
3. `/auth/callback` calls `exchangeCodeForSession(code)` (PKCE — NOT `verifyOtp`), clears cookie, redirects to `/`
4. Middleware runs on every request; reads session cookie, populates `Astro.locals.{session, user, supabase}`

**Rate-limit guard:** if `otp_pending` cookie matches submitted email, skip resend and show verify screen. `force=1` param bypasses.
**Sessions:** access token 1 h + refresh token 60 days as `httpOnly` cookies; middleware refreshes silently.
**Profile auto-create:** trigger creates `profiles` row on first sign-up; username = email local-part (e.g. `hakem`).

### Dev bypass

`DEV_BYPASS_AUTH=true` in `.env` makes the middleware skip real auth entirely:
- Injects a hardcoded mock user (`de22d43d-ef42-4233-8f73-0c8ab748684e` / `hakem@ebi.ac.uk`)
- Uses a service-role Supabase client (`createSupabaseAdminClient()` in `src/lib/supabase.ts`) so RLS-gated writes succeed
- Requires `SUPABASE_SERVICE_ROLE_KEY` to be set in `.env`
- Only safe for local development — never deploy with this flag set

---

## Design System — Themeable "Coffee Lab"

All color tokens are CSS custom properties (`--c-*`) in `src/styles/global.css`.
Default: **light parchment** theme. Dark overrides under `html[data-theme="dark"]`.

| Token | Light | Dark |
|-------|-------|------|
| `--c-bg` | `#FAF5EE` | `#0A0705` |
| `--c-surface` | `#FFFFFF` | `#160E08` |
| `--c-accent` | `#C47820` | `#C47820` (same) |
| `--c-ink` | `#1C0F05` | `#F0DCC8` |
| `--c-border` | `#E5D5B8` | `#422610` |
| `--c-err` | `#B01C1C` | `#C84040` |

RGB-channel variants (`--c-ink-rgb`, `--c-accent-rgb`, `--c-ok-rgb`, `--c-err-rgb`) exist for `rgba()` in inline styles.

**Fonts:** `Fraunces` (display headings) · `Outfit` (body) · `IBM Plex Mono` (data/numbers)

### Theme toggle

- `Layout.astro` has a moon/sun button (`#theme-toggle`) in the top-bar
- **Anti-FOUC:** `<script is:inline>` in `<head>` reads `localStorage('coffee-theme')` and sets `data-theme` before first paint
- Client-side script flips `data-theme` and persists to `localStorage`
- CSS switches icons: `.icon-moon` visible by default; `.icon-sun` visible when `html[data-theme="dark"]`

---

## Key Files

```
src/
  components/
    BeansList.tsx         # Bean cards: star vote, heuristics, finish-bag
    CoffeeLogButton.tsx   # Big log button + bean picker sheet
    LeaderboardView.tsx   # Rankings table with period filter (week/month/all)
  layouts/Layout.astro    # Shell: top bar, bottom nav, theme toggle
  lib/
    supabase.ts           # Server-side Supabase client (cookie-based, @supabase/ssr)
                          # Also exports createSupabaseAdminClient() (service role, bypasses RLS)
    supabase.client.ts    # Browser Supabase singleton
  middleware.ts           # Auth middleware → Astro.locals; dev bypass logic
  pages/
    index.astro           # Home: log button + activity feed
    beans.astro           # Bean library (fetches cup counts for heuristics)
    leaderboard.astro     # Rankings + per-bag cost calculation
    profile.astro         # User stats (all-time, month, week) + sign out
    auth/
      signin.astro        # Email form, domain check, otp_pending cookie
      verify.astro        # "Check inbox" + Resend
      callback.astro      # exchangeCodeForSession (PKCE)
      signout.astro       # Clears session
    api/
      coffee/log.ts       # POST — log a coffee (optional bean_bag_id)
      beans/add.ts        # POST — add a new bean bag
      beans/vote.ts       # POST — upsert bean vote (1–5)
      beans/finish.ts     # POST — mark bag as finished (is_active=false)
  styles/global.css       # Design tokens, animations, component styles
  types.ts                # Shared TypeScript interfaces
supabase/
  migrations/001_initial.sql  # Full schema + RLS + auto-profile trigger (already applied)
```

---

## Bean Bag Features

### 9g/cup heuristics (computed in `beans.astro` and `index.astro`)

```typescript
const GRAMS_PER_CUP = 9
const cups_possible = Math.floor(bean.weight_grams / GRAMS_PER_CUP)
const cups_logged   = cupsPerBag.get(bean.id) ?? 0
const remaining     = Math.max(0, cups_possible - cups_logged)
const pct           = Math.min(100, (cups_logged / cups_possible) * 100)
const isLow         = bean.is_active && pct >= 75  // "Running low" badge
```

`BeanWithStats` in `types.ts` carries `cups_logged` and `cups_possible`.

### Cost split (`leaderboard.astro`)

- **Active bags:** denominator = estimated servings = `Math.floor(weight_grams / 9)`
- **Finished bags:** denominator = actual cups logged from `coffee_logs` (more accurate)
- User's cost = `(user_cups / total_cups_from_bag) × bag_price_cents` summed across all bags

### Mark bag as finished

- `POST /api/beans/finish` — sets `is_active = false`
- UI: two-tap confirm in `BeansList.tsx` (`confirming` state; first tap shows "Sure?", second confirms)

---

## Coffee Logging — Bean Picker

`CoffeeLogButton.tsx` logic on button press:
- **0 active bags** → log immediately with `bean_bag_id: null`
- **1 active bag** → log immediately with that bag's ID (no picker shown)
- **2+ active bags** → show `BeanPickerSheet` modal; user selects a bag, then logs

---

## Database Tables

All have RLS enabled. Reads are public; writes require `auth.uid()`.

| Table | Key columns |
|-------|-------------|
| `profiles` | `id` (FK → auth.users), `username`, `full_name`, `avatar_url` |
| `bean_bags` | `id`, `name`, `roaster`, `origin`, `weight_grams`, `price_cents`, `notes`, `is_active`, `created_by` |
| `coffee_logs` | `id`, `user_id`, `bean_bag_id` (nullable), `logged_at` |
| `bean_votes` | `id`, `user_id`, `bean_bag_id`, `rating` (1–5), `updated_at` |

---

## API Routes

| Route | Method | Auth | Notes |
|-------|--------|------|-------|
| `/api/coffee/log` | POST | required | Body: `{ bean_bag_id?: string \| null }` |
| `/api/beans/add` | POST | required | Body: `{ name, roaster?, origin?, weight_grams, price_cents, notes? }` |
| `/api/beans/vote` | POST | required | Body: `{ bean_bag_id, rating }` — upserts |
| `/api/beans/finish` | POST | required | Body: `{ bean_bag_id }` — sets is_active=false |

---

## Dev Commands

```bash
pnpm dev       # local dev server (usually port 4321, may shift to 4322)
pnpm build     # SSR build → dist/
pnpm preview   # preview the build
```

`.env` variables needed:
```
PUBLIC_SUPABASE_URL=...
PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...      # only for dev bypass
DEV_BYPASS_AUTH=true               # dev only — skip magic link
```
