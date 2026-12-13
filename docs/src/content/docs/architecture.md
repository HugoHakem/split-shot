---
title: "How it's built"
description: "A static single-page app talking straight to Supabase, where the database enforces every rule."
---

Split Shot is a static single-page app talking straight to Supabase. There is no server code of our own: the database is the backend, and it enforces every rule.

```
phone (PWA) ──HTTPS──▶ Supabase: Postgres + row-level security + auth
   │                       ▲
   └── static files ◀── Cloudflare Pages (or any static host)
```

## The app

- **SvelteKit 3 + Svelte 5**, built with `adapter-static` as an SPA (`200.html` fallback). Only the landing page and the Guide are prerendered.
- **PWA** via `@vite-pwa/sveltekit`: the app's files are cached for offline start; database calls never are. Installed apps update automatically.
- **State** lives in small rune-based stores in `src/lib/`:
  - `session.svelte.ts`: sign-in (anonymous by default, email codes optional).
  - `group.svelte.ts`: the caller's groups, the active one and its members.
  - `coffee.svelte.ts`: supplies on the shelf, today's taps, my balance.
  - `pot.svelte.ts`: the pot and everyone's balance.
- **Several groups per person.** Each tab looks at one group (`active-group.ts`); the Supabase client adds an `x-group-id` header to every request (`supabase.ts`), and the database scopes everything to it.

## The database

One readable setup file, `supabase/migrations/0001_init.sql`, in sections: tables, internal helpers, row-level security, then the functions the app calls.

- **Read-only tables.** Row-level security lets members read their group's data. Every change goes through a `security definer` function that checks who is asking, validates, and writes the audit trail.
- **Which group.** `internal.me()` and `public.my_group_id()` read the request's `x-group-id` header and narrow the caller's own memberships to it. The header grants nothing: naming a group you are not in returns nothing.
- **Money is a ledger**, modelled on [Spliit](https://spliit.app): an entry has a payer and is split over participants by shares; the group's pot is a participant like any member. Balances are computed, never stored; corrections are reversing entries; amounts are integer cents.
- **Supplies and logs.** A supply is a bag of beans or a carton of milk. A coffee log is one or two units (single or double) from a bag; a milk log is one portion from a carton. While a supply is open its cost is estimated per unit; when it is finished, its price is split by the units each person logged from it.
- **Currency** is set per group (a list of currencies with cents, since amounts are stored in hundredths) and can change only until the first ledger entry.
- **Absent owner.** `internal.last_seen` keeps the day each member last opened the app (written at most once a day by `mark_seen`). It sits in the `internal` schema, out of the API, so members can't read each other's. After 30 days without the owner, `ownership_claim` tells whoever runs the pot (or any member, if the owner ran it) that they may take over with `claim_ownership`.
- **Tests** are pgTAP files in `supabase/tests/`, run with `pnpm test:db`.

## The cup

`src/lib/components/Cup.svelte` draws the cup from above with CSS and SVG.

- **Coffee**: `PourStream.svelte` draws the stream along a path (`pour.ts`); the cup fills from the centre and the crema rises through the espresso. Crema bubbles form after a pour.
- **Milk**: `MilkStream.svelte` draws the jug's stream; the timeline is in `milk.ts`. Each latte art in `art.ts` (an upright leaf, a swan, a layered heart) is a set of SVG shapes in pouring order, with its own gradients, which bloom one after another where the stream lands; then the pull-through draws its last stroke. Each milk tap pours a different one.
- **Reduced motion**: every animation has a still version.
