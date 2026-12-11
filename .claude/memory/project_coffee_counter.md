---
name: coffee-counter project context
description: Full architecture, design system, features, DB schema, review findings, product scope, and dev setup for CoffeeCounter — current as of 2026-05-02
type: project
---

CoffeeCounter is a mobile-first Astro SSR app for tracking shared coffee consumption, voting on beans, and splitting costs fairly. Originally built for EBI scientists; now open to any group via invite links. Current expected deployment scope is a small trusted daily-use group on free Supabase hosting, not a large public multi-tenant app.

**Why:** People share a machine and buy bags together. They need a tap-to-log interface, bean voting, cost splitting proportional to consumption, bag-level tracking, and debt settlement.

**Current status (2026-05-02 review):** `pnpm build` passes, but the app is not ship-ready until the security and accounting issues in `TODO.md` are resolved. A separate trusted-group product plan lives in `TODO_PRODUCT.md`.

Out of scope for the near-term product:

- Payment integrations, bank details, payment links, or receipts
- Data export and migration tooling
- Notifications, reminders, and automated nudges
- Large public-user-base scaling work

Near-term product priorities after the security fixes:

- Undo/correction flows for coffee logs
- Edit bean bag details
- Reopen finished bags
- Settlement reversal or lightweight confirmation
- Bag-level balance explanations
- Profile display name editing
- Group rename and standalone ownership transfer

---

## Review Findings — 2026-05-02

The deep review found several P0/P1 issues. Use `TODO.md` as the canonical remediation plan.

Ship blockers:

- RLS allows any authenticated user to read all `groups` rows, including invite tokens.
- `group_members` insert policy lets authenticated users self-insert into arbitrary groups and does not prevent self-assigned `owner` role.
- The intended one-group-per-user rule is not enforced by a unique database constraint.
- Owner leave, kick, transfer, and last-member group deletion are not supported by current production RLS, and the API ignores several mutation errors.
- `/api/settle/log` accepts a receiver outside the current group, which can corrupt or hide settlement balances.
- Settlement math rounds each user's share independently and can create impossible one-cent residuals.
- `/api/coffee/log` does not validate that a supplied `bean_bag_id` belongs to the current group and is active.
- `DEV_BYPASS_AUTH=true` uses a service-role client and must never be enabled in production.

Important follow-up security work:

- Restrict `/auth/callback?next=` to safe relative app paths.
- Reduce `profiles_select_all` to group-scoped profile visibility.
- Add CSRF/origin protection for state-changing routes.
- Add automated checks and tests; `astro check` is not configured yet because `@astrojs/check` and `typescript` are missing.

---

## Stack

- **Astro** (`output: 'server'`) with Netlify adapter for SSR
- **React** islands (`client:load`) for interactive components
- **Tailwind CSS v4** via `@tailwindcss/vite` — configured in CSS, no `tailwind.config.js`
- **Supabase** — PostgreSQL + Magic Link email auth
- **pnpm** as package manager
- Deployed to **Netlify**

---

## Auth — Magic Link, any email

1. `POST /auth/signin` — calls `signInWithOtp`, sets `otp_pending` cookie (55 min), redirects to `/auth/verify`
2. User clicks email link → Supabase redirects to `GET /auth/callback?code=...`
3. `/auth/callback` calls `exchangeCodeForSession(code)` (PKCE), clears cookie, redirects to `next` param or `/`
4. Middleware runs on every request; reads session, fetches group membership, populates `Astro.locals.{session, user, supabase, group}`

**Rate-limit guard:** if `otp_pending` cookie matches submitted email, skip resend and show verify screen. `force=1` param bypasses.
**`next` redirect:** signin passes `?next=` through `emailRedirectTo` so post-login redirects (e.g. `/join/[token]`) work correctly.
**Sessions:** access token 1 h + refresh token 60 days as `httpOnly` cookies; middleware refreshes silently.
**Profile auto-create:** trigger creates `profiles` row on first sign-up; username = email local-part.

### Dev bypass

`DEV_BYPASS_AUTH=true` in `.env` skips real auth:

- Supports **3 mock users** switchable at runtime — no re-deploy needed:
  - `hakem` (`de22d43d-ef42-4233-8f73-0c8ab748684e`)
  - `testuser2` (`aaaaaaaa-0000-4000-8000-000000000002`)
  - `testuser3` (`aaaaaaaa-0000-4000-8000-000000000003`)
- Switch user by visiting `?dev_user=0/1/2` on any page (sets `dev_mock_user` cookie)
- A yellow floating pill above the bottom nav shows the active user and switcher links (only visible in bypass mode)
- Uses `createSupabaseAdminClient()` (service role, **bypasses RLS** — all queries must include explicit `group_id` filters)
- Requires `SUPABASE_SERVICE_ROLE_KEY` in `.env`

---

## Groups

Every user belongs to exactly **one group**. All data (beans, logs, settlements) is scoped to the group.

### Onboarding flow

- Middleware redirects authenticated users with no group to `/profile` (not `/groups/new`)
- `/profile` shows a "no group" card when user has no group — inline join input (POSTs to `/groups/new`) + "Create a group" link
- `/groups/new` — create a new group OR paste an invite link to join
- `/join/[token]` — confirm-join page for invite links
- No-group users only see the Profile nav item; Home/Beans/Rankings/Settle are hidden
- All 4 main pages also have page-level `if (!group) redirect('/profile')` guards

### Invite links

- Format: `{origin}/join/{group.invite_token}` — invite_token is a UUID
- Owner can regenerate the token via `POST /api/groups/invite-refresh`
- The invite URL is shown in the profile page group card (copy button for all members)

### Leaving a group

- `POST /api/groups/leave` — debt-checked; requires `new_owner_id` in body if owner with others remaining
- If last member: group is deleted entirely
- Debt check: runs the same Minimum Cash Flow calculation as `settle.astro`; blocks if `|net| >= 1 cent`

### Removing a member (owner only)

- `POST /api/groups/kick` — owner-only; same debt check as leave; re-uses `getUserNetCents` exported from `leave.ts`
- Profile page shows Remove button per non-self member; clicking opens a bottom-sheet confirmation modal (modal-backdrop/modal-sheet pattern) with member name, warning, and full-width buttons

### Ownership transfer

- Owner's "Leave group" first-click reveals a successor picker (`<select>` of other members)
- Second click sends `new_owner_id` to `/api/groups/leave`

---

## Design System — Themeable "Coffee Lab"

All color tokens are CSS custom properties (`--c-*`) in `src/styles/global.css`.
Default: **light parchment** theme. Dark overrides under `html[data-theme="dark"]`.

| Token         | Light     | Dark             |
| ------------- | --------- | ---------------- |
| `--c-bg`      | `#FAF5EE` | `#0A0705`        |
| `--c-surface` | `#FFFFFF` | `#160E08`        |
| `--c-accent`  | `#C47820` | `#C47820` (same) |
| `--c-ink`     | `#1C0F05` | `#F0DCC8`        |
| `--c-border`  | `#E5D5B8` | `#422610`        |
| `--c-err`     | `#B01C1C` | `#C84040`        |

RGB-channel variants (`--c-ink-rgb`, `--c-accent-rgb`, `--c-ok-rgb`, `--c-err-rgb`) exist for `rgba()` in inline styles.

**Fonts:** `Fraunces` (display headings) · `Outfit` (body) · `IBM Plex Mono` (data/numbers)

### Theme toggle

- `Layout.astro` has moon/sun button (`#theme-toggle`) in the top bar
- **Anti-FOUC:** `<script is:inline>` reads `localStorage('coffee-theme')` and sets `data-theme` before first paint
- Layout top bar also shows a group name badge (amber pill, `IBM Plex Mono`) when user is in a group

---

## Key Files

```
src/
  components/
    BeansList.tsx           # Bean cards: star vote, heuristics, finish-bag
                            # "By type" tab groups bags by name with aggregated stats + notes
                            # Voting locked on finished bags; cups_logged shown on finished cards
    CoffeeLogButton.tsx     # Big log button + bean picker sheet
                            # Disabled + hint when no active bags
    LeaderboardView.tsx     # Rankings table; period filter (week/month/all) computed client-side
                            # Accepts raw logs+profiles; no cost data (owned by settle panel)
    SettleUI.tsx            # Debt settlement panel + history
  layouts/Layout.astro      # Shell: top bar (with group badge), bottom nav, theme toggle
  lib/
    supabase.ts             # Server-side Supabase client (cookie-based, @supabase/ssr)
    supabase.client.ts      # Browser Supabase singleton
  middleware.ts             # Auth + group fetch → Astro.locals; redirect groupless users
  pages/
    index.astro             # Home: log button + activity feed (auth required)
    beans.astro             # Bean library (auth required)
    leaderboard.astro       # Rankings by cup count (auth required); passes raw logs+profiles to client
    settle.astro            # Debt settlement (auth required)
    profile.astro           # Stats + group card (member list, invite link, leave/kick)
    groups/
      new.astro             # Create group or join by pasting invite link
    join/
      [token].astro         # Confirm-join page for invite links
    auth/
      signin.astro          # Email form; passes ?next through emailRedirectTo
      verify.astro          # "Check inbox" + Resend
      callback.astro        # exchangeCodeForSession (PKCE); reads ?next for redirect
      signout.astro         # Clears session
    api/
      coffee/log.ts         # POST — log coffee; injects group_id from locals
      beans/add.ts          # POST — add bean bag; injects group_id from locals
      beans/vote.ts         # POST — upsert bean vote (1–5)
      beans/finish.ts       # POST — mark bag finished (is_active=false)
      settle/log.ts         # POST — record settlement; injects group_id from locals
      groups/
        leave.ts            # POST — leave group (debt check, new_owner_id required for owner)
                            # Exports getUserNetCents() for reuse by kick.ts
        kick.ts             # POST — owner removes a member (debt check)
        invite-refresh.ts   # POST — owner regenerates invite token
  styles/global.css         # Design tokens, animations, component styles
  types.ts                  # Shared TypeScript interfaces incl. Group, UserGroup
  env.d.ts                  # App.Locals: session, user, supabase, group
supabase/
  migrations/
    001_initial.sql         # profiles, bean_bags, coffee_logs, bean_votes + RLS
    002_settlements.sql     # settlements table + RLS
    003_groups.sql          # groups, group_members; group_id on all tables; RLS via
                            # get_my_group_id() security-definer fn; EBI Lab migration
```

---

## RLS Architecture (post-migration 003)

All data is filtered by group using a **security-definer helper function** to avoid recursive RLS:

```sql
-- Returns current user's group_id without triggering RLS on group_members
create function public.get_my_group_id() returns uuid
  language sql security definer stable as $$
    select group_id from public.group_members where user_id = auth.uid() limit 1
  $$;
```

Policies on `bean_bags`, `coffee_logs`, `settlements` use: `group_id = public.get_my_group_id()`
Policies on `bean_votes` use an EXISTS subquery to check the bean_bag's group.
The `groups` table allows any authenticated user to SELECT (needed for invite token lookup).

**Important:** The dev admin client bypasses RLS entirely. All page queries and API routes must include explicit `.eq('group_id', group.id)` filters. Profiles (no group_id column) must be fetched via `group_members` join rather than directly from `profiles`.

---

## Bean Bag Features

### 9g/cup heuristics

```typescript
const GRAMS_PER_CUP = 9;
const cups_possible = Math.floor(bean.weight_grams / GRAMS_PER_CUP);
const cups_logged = cupsPerBag.get(bean.id) ?? 0;
const remaining = Math.max(0, cups_possible - cups_logged);
const pct = Math.min(100, (cups_logged / cups_possible) * 100);
const isLow = bean.is_active && pct >= 75;
```

### Price per cup (beans page only)

- **Active bags:** denominator = estimated servings = `Math.floor(weight_grams / 9)` — shown as `~€X.XX/cup`
- **Finished bags:** denominator = actual `cups_logged` — shown as `€X.XX/cup` (exact)
- Cost accounting is **not** shown on the leaderboard — owned entirely by the debt settlement panel

### Debt settlement (`settle.astro`, `api/settle/log.ts`)

Uses **Minimum Cash Flow** (greedy algorithm) to minimise transaction count.
Net balances are computed from finished bags only, then adjusted by recorded settlements.
The same `getUserNetCents()` logic from `leave.ts` is used to gate group leave/kick.

---

## Coffee Logging — Bean Picker

`CoffeeLogButton.tsx` logic on button press:

- **0 active bags** → button disabled, hint: "No active bags — add beans first"
- **1 active bag** → log immediately with that bag's ID
- **2+ active bags** → show `BeanPickerSheet` modal; user selects a bag

---

## Database Tables

All have RLS. All data-tables have a `group_id` FK (added in migration 003).

| Table           | Key columns                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| `profiles`      | `id` (FK → auth.users), `username`, `full_name`, `avatar_url`                                                       |
| `groups`        | `id`, `name`, `invite_token` (uuid, unique), `created_by`, `created_at`                                             |
| `group_members` | `group_id`, `user_id`, `role` ('owner'\|'member'), `joined_at`                                                      |
| `bean_bags`     | `id`, `name`, `roaster`, `origin`, `weight_grams`, `price_cents`, `notes`, `is_active`, `registered_by`, `group_id` |
| `coffee_logs`   | `id`, `user_id`, `bean_bag_id` (nullable), `logged_at`, `group_id`                                                  |
| `bean_votes`    | `id`, `user_id`, `bean_bag_id`, `rating` (1–5)                                                                      |
| `settlements`   | `id`, `payer_id`, `receiver_id`, `amount_cents`, `note`, `settled_at`, `group_id`                                   |

---

## API Routes

| Route                        | Method | Auth       | Notes                                                                                |
| ---------------------------- | ------ | ---------- | ------------------------------------------------------------------------------------ |
| `/api/coffee/log`            | POST   | required   | `{ bean_bag_id? }` — group_id injected from locals                                   |
| `/api/beans/add`             | POST   | required   | `{ name, roaster?, origin?, weight_grams, price_cents, notes? }` — group_id injected |
| `/api/beans/vote`            | POST   | required   | `{ bean_bag_id, rating }` — upserts                                                  |
| `/api/beans/finish`          | POST   | required   | `{ bean_bag_id }` — sets is_active=false                                             |
| `/api/settle/log`            | POST   | required   | `{ receiver_id, amount_cents, note? }` — group_id injected                           |
| `/api/groups/leave`          | POST   | required   | `{ new_owner_id? }` — required when owner with others; debt-checked                  |
| `/api/groups/kick`           | POST   | owner only | `{ user_id }` — removes member; debt-checked                                         |
| `/api/groups/invite-refresh` | POST   | owner only | Regenerates group invite_token                                                       |

---

## Dev Commands

```bash
pnpm dev       # local dev server (port 4321)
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
