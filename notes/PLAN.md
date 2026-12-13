# Split Shot (CoffeeCounter v2) — Rewrite Plan

> Status: draft, updated 2026-12-11. Sources: an early brainstorm (not kept), the Claude Design canvas "Coffee split app screens" (pages **v2 · Crema** and **v3 · Pot & motion**), and a review of [Spliit](https://github.com/spliit-app/spliit) (MIT), an open-source Splitwise alternative.

## 1. Goals

- Feel like an app, not a website: instant tab switches, installable to the home screen, works on flaky lab Wi-Fi.
- Logging a shot takes one tap from the home screen (two if switching Single/Double/Milk).
- Joining takes seconds: open the invite link, pick your name, tap the cup. No email required.
- Money is simple for a lab: a **shared pot run by a treasurer**, topped up by members, with exact per-bag costs.
- More personality: Crema look, pour / latte-art animations, a League with awards.
- **Open source and self-hostable**: any lab can deploy its own copy on its own Supabase project.

## 2. Decisions so far

| Topic          | Decision                                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Repository     | Start a **new public repo** for v2 (AGPL-3.0, see §14). This repo stays private as the archive.                                                                                                  |
| Framework      | **SvelteKit static SPA** (Svelte 5 runes) + PWA. Confirm the current SvelteKit major at scaffold time.                                                                                     |
| Backend        | **Supabase** (Postgres, RLS, auth).                                                                                                                                                        |
| Hosting        | **Cloudflare**, a Worker serving the static build (`wrangler.jsonc`; Cloudflare now sets Git projects up as Workers; moved from Netlify on 2026-12-13, whose free plan now overlays a badge on the app). Self-hosters follow the guide; no deploy button.                                                                                                           |
| Database setup | One fresh **`0001_init.sql`** for v2; numbered migrations only after launch.                                                                                                               |
| Auth           | **Anonymous sign-in via invite link**; adding an email is optional (keeps your account across devices). No email-domain rule.                                                              |
| Group creation | Deployment setting **`GROUP_CREATION`** = `open` / `allowlist` / `closed`.                                                                                                                 |
| Units          | Shots: **single = 1 unit, double = 2 units**. **Milk is its own log** (one portion per tap), from a milk supply (§12).                                                                    |
| Money model    | Spliit-style **entries**: every money event has a payer and a split by shares. Bags are split by shot units once finished; a **live estimate** is shown before that.                       |
| Ledger         | Entries and logs are never edited; corrections are reversing entries; balances are **derived in the database**, never stored.                                                              |
| Pot            | A **pot** is a participant in the ledger. A **treasurer** (transferable role) buys bags from it. Members can still buy a bag themselves.                                                   |
| Payments       | Pot payment method: **PayPal** (default, PayPal.me link with amount filled in) or **Other** (free-text instructions). Top-ups are **pending until the treasurer confirms**. No PayPal API. |
| Leavers        | Leaving mid-bag: pay units × current estimate; that share is frozen. Leftover credit is refunded Pot → leaver.                                                                             |
| Cleanup        | Group deletion with a **30-day restore window**, then purge. Anonymous users who never joined a group are deleted after ~7 days.                                                           |
| Screens        | **Cup / Bags / League** tabs; profile, group and payments behind the avatar; settle-up appears in context.                                                                                 |
| Onboarding     | Landing page, invite-link join, "Add to home screen" step, one-tap tutorial.                                                                                                               |

## 3. What carries over vs. what is rewritten

**Carries over (as reference, adapted into the new repo):**

- Security approach: group isolation in RLS, members only see their own group.
- The rules encoded in migrations `001`–`010`: invite join and refresh, leave / kick / transfer ownership, finish / reopen / deactivate bag, same-day undo, settlement reversal, audit trail. These are rewritten into the single `0001_init.sql` (§4.1), not copied file by file.
- `src/lib/balances.ts` logic (largest-remainder cent allocation) and `tests/balances.test.ts` cases, ported to SQL with the TS version kept for tests.
- `tests-db/` integration-test approach (`pnpm test:db` against local Supabase).

**Rewritten:**

- All pages and React islands → Svelte components.
- `src/pages/api/*` (Astro endpoints) → Postgres functions (RPC) or RLS-guarded inserts called from the client.
- Auth: server cookie flow (`@supabase/ssr`, middleware, `otp_pending` cookie, magic link) → client-side anonymous sign-in, with optional email linking.
- Design system: Dark Espresso Lab tokens → Crema tokens (dark + light).

## 4. Data model

### 4.1 One setup file

- The app is not in production, so v2 starts from a single, readable `supabase/migrations/0001_init.sql`, organized by section (tables, RLS, functions, triggers, scheduled jobs).
- Reset the current dev Supabase project (or create a new one) so it matches.
- **After launch**, every schema change is a new numbered migration (`0002_…`): deployed databases (yours and self-hosters') hold real data and have already run `0001`.

### 4.2 Groups, members, roles

- `groups`: `name`, `invite_code`, `treasurer_id`, `pot_method ('paypal'|'other')`, `paypal_handle`, `pot_instructions`, `grams_per_unit` (default 9: single 9 g, double 18 g), `currency` (GBP), `deleted_at`.
- `group_members`: `group_id`, `user_id`, `display_name`, `role ('owner'|'member')`, `joined_at`, `left_at`.
- Treasurer is a column on the group, transferable by the owner or the current treasurer.

### 4.3 Participants and the pot

- `participants`: one row per member **and one row per group for the pot** (`kind 'member'|'pot'`, `user_id` null for the pot). All money references point at participants, so the pot needs no special cases.

### 4.4 Coffee logs

> Superseded by §12: `logs` with `kind (coffee|milk)` and `supply_id`.

- `coffee_logs`: `group_id`, `participant_id`, `bean_bag_id`, `units smallint check (units in (1,2))`, `milk boolean`, `logged_at`, `voided_at`.
- Same-day undo voids the latest log.

### 4.5 Bags

> Superseded by §12: `supplies` with `kind (beans|milk)`; ratings and notes stay for beans.

- `bean_bags`: name, roaster, origin, `weight_grams`, `price_cents`, `opened_at`, `finished_at`, `voided_at`, `entry_id` (the money entry that paid for it).
- Ratings and tasting notes: `bean_votes` (rating 1–5); `bag_notes`, five per bag at most: those printed on the bag (given when it is added) and words members add (letters, up to 20, lower-cased; a word nobody picks any more goes); `bean_notes`, who picks which (picking is agreeing). The owner and whoever added the bag can remove a note.

### 4.6 Money entries (Spliit-style)

- `entries`: `group_id`, `kind ('bag'|'top_up'|'refund'|'leaver_settlement'|'transfer')`, `paid_by` (participant), `amount_cents`, `status ('pending'|'confirmed'|'rejected')`, `confirmed_by`, `confirmed_at`, `reverses_entry_id`, `note`, `created_at`.
- `entry_shares`: `entry_id`, `participant_id`, `shares` — who the entry is for, split by shares.
- How each event maps:
  - **Bag paid from the pot**: kind `bag`, paid by the pot. Shares = each member's units from that bag, filled in when the bag is finished.
  - **Bag bought by a member**: same, paid by the member.
  - **Top-up**: kind `top_up`, paid by the member, one share for the pot. `pending` until the treasurer confirms.
  - **Payment** (groups without a pot): kind `payment`, paid by the member paying, one share for the member paid. `pending` until the one paid confirms it, with the amount that arrived (only that is settled).
- **Pot or no pot** (`groups.has_pot`, chosen at creation, pot by default): without one, members pay each other back like Splitwise. Settle-up suggestions are the fewest payments that square everyone (exact for up to 16 people with a position, then largest-to-largest), from finished supplies only (`settled_cents`), counting waiting payments as on their way. Any member can start a pot (they keep it); its keeper can retire it once it holds no cash, has no top-up waiting and no open bag bought from it. One keeper at a time for now (co-keepers later, as a new migration).
  - **Refund / paying a member back**: kind `refund`, paid by the pot, one share for the member.
  - **Leaver**: kind `leaver_settlement` at the estimate; when the bag is finished, the leaver's units are excluded from the split and the price is reduced by what they paid.
- Only `confirmed`, non-reversed entries count in balances. `bag` entries confirm automatically.

### 4.7 Balances in the database

- `participant_balances(group_id)`: per participant, `paid − share`, from confirmed entries (largest-remainder rounding per entry, so totals always add up).
- `open_bag_estimates(group_id)`: estimated cost per unit and each member's running estimate for open bags.
- `pot_status(group_id)`: pot balance and "bags left" hint.
- Member **credit** shown on the Cup screen = confirmed balance − running estimate on open bags.
- Settle-up suggestions (rarely needed with a pot) use Spliit's **stable ordering**, so making one suggested payment doesn't reshuffle the others.
- Port `balances.test.ts` cases to SQL tests; add pot, top-up, leaver and units cases. Check the old TODO bug ("paid £10, still shown −£5") is covered.

### 4.8 League

- `league(group_id, period)`: coffees per member; the leader is **Top shot**. Awards (2026-12-12, replacing Most generous and Best taste, which rewarded pre-paying and whoever runs the pot): **Early bird**, **Night owl** (latest coffee; before 5 am counts as the night before), **Snooze button** (latest first coffee), **Double trouble**, **Latte lover**, **Back-to-back** (shortest gap, a minute or more), **One and done**, **Coffee deprived** (fewest, only people in the group the whole month; not all time), **Comeback kid** (back after a week or more). Only once two people have had coffee. Monthly by default; a **trophy cabinet** counts each person's wins over finished months, computed from the logs like balances. Definitions in `internal.awards`, wording in `src/lib/awards.ts`.

### 4.9 Activity and export

- `audit_events` (as today) feeds an **Activity** list in the avatar menu.
- **CSV / JSON export** of entries and logs for the treasurer.

### 4.10 Cleanup jobs (`pg_cron`)

- Purge groups whose `deleted_at` is more than 30 days ago.
- Delete anonymous users with no group membership after ~7 days.

## 5. Auth and access

- **Join**: invite link → silent anonymous sign-in → pick your display name → in the group.
- **New phone** (trust-based, as in Spliit and Tricount, where the link is the key and you pick who you are): open the invite link → "Already in this group on another phone?" → pick your name. The new phone takes over the name and history, the old phone loses access, and the move is recorded in the activity. The owner and the treasurer cannot be reclaimed this way; they sign in with their email.
- **Optional email**: "Add your email to keep your history on a new phone" links an email to the same account (Supabase identity linking). Recommended for the treasurer.
- **No access without an invite**: RLS gives a user with no membership nothing to read or write. Invite codes can be refreshed.
- **Group creation**, per deployment (`GROUP_CREATION`):
  - `open`: anyone can create a group.
  - `allowlist`: only users whose linked email matches `GROUP_CREATION_ALLOWLIST` (emails or domains, e.g. `example.org`).
  - `closed`: no new groups.
  - Enforced in the `create_group` database function, not only in the UI.
- **Abuse**: if anonymous sign-ups are abused, enable Supabase's CAPTCHA protection (Turnstile) in the dashboard.

## 6. Screens

| Screen                   | Contents                                                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| **Landing** (signed out) | One screen: what it is, sign in, "open your invite link". Prerendered.                                                              |
| **Join** (`/join/:code`) | Group name, members, who runs the pot → Join → pick your name.                                                                      |
| **Install + tutorial**   | "Add to home screen" (iOS instructions; Android install button), then "tap the cup".                                                |
| **Cup** (home)           | Your credit, the animated cup, Single / Double / Milk, current bag. Low-credit banner → Top up.                                     |
| **Top up** (sheet)       | £5 / £10 / £20. PayPal → opens `paypal.me/<handle>/<amount>GBP`, records a pending top-up. Other → treasurer's note + "I paid £__". |
| **Bags**                 | Open bags with level gauge and "~N shots left", ratings, tasting notes; "Add bag" (from the pot / I bought it); finished bags.      |
| **Bag empty**            | Final cost per unit vs. estimate, your share, the full split behind a link.                                                         |
| **League**               | Leader card with title, ranked bars, awards.                                                                                        |
| **Avatar menu**          | Profile, add email, group (invite, members, treasurer), activity, export, theme.                                                    |
| **Treasurer**            | Pot level, top-ups to confirm/reject, pay a member back, payment method, hand the pot over.                                         |

## 7. Look and motion

- **Warm craft** look (§12): Crema palette (dark + light, following the system), Bricolage Grotesque for big numbers and headings, Inter for body. No serif.
- **Pour**: on tap, a stream spirals into the cup and the crema floods and settles; a double pours longer.
- **Milk**: its own tap and animation: a milk stream that draws latte art on the crema, a different one each tap: an **upright leaf with a heart**, a **swan**, a **layered heart** (each poured part by part, then pulled through); the artwork is in `src/lib/art.ts`.
- **Bag gauge**: level drops as units are logged.
- SVG + CSS / Web Animations. No WebGL. ≤ ~1.2 s, interruptible on rapid taps, off under `prefers-reduced-motion`. `navigator.vibrate` where supported.

## 8. Open source and self-hosting

- **License**: AGPL-3.0-only for the code; the name and visuals reserved (§14).
- **README**: what it is, features, screenshots, run locally, deploy your own, configuration reference, contributing.
- **Deploy your own** (documented step by step):
  1. Create a Supabase project; apply `supabase/migrations` (`supabase db push`, or paste `0001_init.sql` in the SQL editor).
  2. Enable anonymous sign-ins (and email, if wanted) in Supabase Auth settings; add the site URL to redirect URLs.
  3. "Deploy to Netlify" button; set `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `GROUP_CREATION` (+ allowlist).
  4. Note: free Supabase projects pause after ~1 week of inactivity (restorable, no data loss); document an optional weekly keep-alive GitHub Action.
- **Two kinds of docs.** The app's own **Guide** (`/guide`) is for members: how logging, the shelf and the pot work, plus a link to the developer docs (the repo until the site exists). Docs for self-hosters and contributors (deploy your own, configuration, architecture, data model, contributing) are written as Markdown in the repo and published as a proper docs site at launch (phase 9), e.g. Read the Docs.
- **`.env.example`** listing every variable with a comment.
- **Build-time config**: a static SPA bakes env vars in at build time; self-hosters change them in Netlify and redeploy. Server-enforced settings (`GROUP_CREATION`) also live in the database (a `settings` table set during setup), since the client can't be trusted to enforce them.

## 9. Project setup and quality

- **CI** (GitHub Actions, read-only permissions): type check (`svelte-check`), lint, format check, unit tests.
- **Database tests**: local Supabase via CLI + Docker, run in CI.
- **End-to-end tests** (Playwright, phone viewport): join via invite, log shots, top up + confirm, finish a bag, leave a group, PWA installability.
- **Dependabot** for npm and GitHub Actions.
- No analytics: each group runs its own copy and knows its users (decided 2026-12-12). If a public instance ever needs them, follow Spliit: off by default, cookieless, no group names or IDs.

## 10. Phases

1. **New repo + setup**: SvelteKit static + PWA, open-source license, README skeleton, `.env.example`, CI, Dependabot, Netlify deploy.
2. **Schema**: `0001_init.sql` (§4), SQL balance functions + tests, cleanup jobs. Reset the dev Supabase project.
3. **Auth + join**: anonymous sign-in, invite join, display name, optional email linking, `GROUP_CREATION`.
4. **Cup + Bags**: logging with units/milk, undo, add/finish/reopen/rate bags, estimates.
5. **Pot**: top-up sheet, treasurer queue, pot status, refunds, treasurer handover.
6. **League, Bag empty, leavers, activity, export.**
7. **Onboarding**: landing, install step, tutorial.
8. **Motion polish**: pour, latte art, gauge, haptics.
9. **Launch**: self-hosting guide, end-to-end tests green, production Supabase settings, first public release.

## 11. Open questions (decided 2026-12-12)

- **Best taste** award with pot-bought bags: dropped with the awards revision (§4.8), as whoever runs the pot picks most bags.
- **Currency**: per group, chosen when starting it (guessed from the browser's region), changeable by the owner until the first ledger entry. Currencies with cents only. Done.
- **Leftover credit on leave**: whoever runs the pot decides, with the existing pay-back tool. Unchanged.
- **Translations**: English only for launch.
- **Absent owner**: after 30 days without the owner opening the app, whoever runs the pot can take over (any member, if the owner ran the pot too, taking both roles). Done.
- **Offline taps**: keep refusing for launch (money is never guessed).

## 12. Revision (2026-12-12): Warm craft look, and supplies

Decided after the design review on the canvas "Split Shot — design directions" (row C).

### Look: Warm craft

- Crema's warmth (latte palette, caramel cup, caramel primary button) with a calmer structure: hairlines instead of nested cards, mostly regular-weight body text, one accent per screen, money owed shown as neutral information (never red).
- Bricolage Grotesque (one step lighter) for numbers and headings, so the app stays playful. No serif.
- Selected options are a white (dark: raised) pill that slides between options. Tab bar with icons.
- Interaction: press feedback (`scale(0.97)`, 160 ms ease-out) on everything pressable, transforms instead of width animations, hover only on devices that hover.

### Supplies: beans and milk

- `bean_bags` becomes **`supplies`** with `kind ('beans'|'milk')`. Milk has a name (Whole, Oat…), a volume and a price, and is bought from the pot or by a member, exactly like a bag. Entry kind `bag` becomes `supply`.
- `coffee_logs` becomes **`logs`** with `kind ('coffee'|'milk')`, `supply_id` and `units` (coffee: 1 or 2; milk: 1 portion). A supply's cost is split by its units once finished, as bags are today. Milk needs an open milk, as coffee needs an open bag.
- **Several open supplies of a kind**: the Cup screen lets you pick which one (remembered on the device). With one open, no choice is shown.
- Estimates: beans by `grams_per_unit` (9 g), milk by `ml_per_portion` (group setting, default 150 ml).
- Undo voids your latest log, coffee or milk.
- The Bags tab becomes **Shelf**: open beans and milk, then finished ones.

## 13. Revision (2026-12-12): several groups per person

As in Spliit or Tricount, a person can be in several groups (a lab and a tea club, two labs). Each group has its own name for them, its own shelf, pot and league.

- **How requests are scoped.** The client names the group it is looking at in an `x-group-id` header on every database request. `internal.me()` and `my_group_id()` narrow the caller's memberships to that group, so every function and row-level security policy stays as it was. The header grants nothing: it only picks among the caller's own memberships. With a single group, no header is needed; with several and none named, reads return nothing and actions answer "Choose a group first."
- **Joining.** Starting or joining a group no longer requires leaving the current one. Joining a group you are already in returns it; a phone already in a group cannot take over someone else in it.
- **App.** The group name in the header opens a switcher (your groups with your name in each, then *Start a group* and *Join a group*). Each tab keeps its own group, and the device remembers the last one. Leaving a group falls back to another of yours, or to the landing page.
- **Why a header rather than a group argument on every function:** it keeps one code path for one or several groups, and the database still checks membership on every request.

## 14. Status (2026-12-12)

Phases 1–8 are done in the code; what is left needs the maintainer.

- **Done since §13**: the latte art (an upright leaf with a heart, a swan and a layered heart, `src/lib/art.ts`), crema bubbles, the Guide (`/guide`) and developer docs (`docs/`: self-hosting, contributing, architecture), PWA packaging (PNG icons, theme colours, offline notice, error page), activity list and CSV exports, the leaving balance, onboarding (welcome step with home-screen install, first-tap hint), a quick crossfade between tabs, Netlify security headers and deploy-button settings, and end-to-end tests (8 phone flows, also in CI).
- **Brand round (2026-12-12)**: the reworked app icon (cup from above, crema in two halves; one dark tile everywhere, a separate maskable PNG); the wordmark on the landing (with an opening: machine and cup, the pour, then the letters grow from the cup), the Guide, the screens before the app and the README (light/dark per GitHub theme); a light/dark toggle that follows the phone unless overridden; slogan "Shared coffee, fairly split." and "group" rather than "lab" in the copy.
- **The opening (2026-12-12)**: front view → a continuous turn (each piece morphs through the drawn turning pose, light following the faces) → cup slides in → pour → the machine bends into P-H and L while S and T pop out from the centre. Drawings in `design/opening/` (front, turning, side), built by `scripts/wordmark-intro.js`; `/dev/opening` (dev server) scrubs the timeline. Considered good enough for launch; further polish deferred.
- **Decided**: licence switched from MIT to **AGPL-3.0-only** before the first release (2026-12-12): anyone may self-host or build on it, but a hosted modified version must publish its source, so nobody can turn it into a closed paid product. The **name, wordmark, icon, opening drawings and latte art are reserved** (README, "Name and visuals"): a modified version offered beyond one's own group, or any commercial use, must rebrand. A contributor agreement will be needed before outside contributions if the maintainer may ever license the code differently. Hosting stays on Netlify (Vercel's free plan is non-commercial only; Cloudflare Pages is the fallback); the README offers only a Netlify deploy button, and other hosts get one when someone asks for it. Developer docs: a Starlight site in `docs/` (Crema theme, wordmark, light/dark switch, configuration reference and upgrading page), published to GitHub Pages from `main`. Node 24 LTS project-wide.
- **Privacy (2026-12-12)**: no cookies or trackers; browser storage only for sign-in and settings, so no consent banner. "Delete my account" (Profile) leaves every group, deletes the sign-in and email, and keeps the history under "Former member". A `/privacy` page names whoever runs the copy and where data lives (`PUBLIC_PRIVACY_CONTACT`, `PUBLIC_DATA_REGION`).
- **Showing the app (2026-12-12)**: no live demo yet. `pnpm media` (Playwright, `e2e/tour.media.ts`) seeds a demo group with two months of history and records a 20-second tour plus four screenshots; they appear on the landing page ("See it in action"), in the README and on the docs home. A public demo group, reset nightly, can follow once a copy is live.
- **Launch (2026-12-13)**: live Supabase reset to v2 (allowlist: the maintainer only), hosting on Cloudflare at split-shot.splitshot.workers.dev. Was waiting on the maintainer: create the Netlify site (and a test Supabase for previews), reset the remote Supabase to the new schema, turn on GitHub Pages (Settings → Pages → Source: GitHub Actions), merge `v2`.

