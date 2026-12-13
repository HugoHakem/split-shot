# Security

## Reporting a vulnerability

Please report it privately, not in a public issue: use **[Report a vulnerability](https://github.com/HugoHakem/split-shot/security/advisories/new)** (the repository's Security tab). You'll get an answer within a week.

Useful to include: what someone could read or change that they shouldn't, and the steps to reproduce it.

## What counts

Split Shot has no server code of its own: the browser talks to Supabase, and row-level security in `supabase/migrations/` decides what each person can see and change. The most useful reports are ways around it, for example:

- reading or changing another group's data;
- a member doing what only the treasurer may (confirming payments, correcting the pot);
- changing the ledger so balances come out wrong;
- starting a group when group creation is restricted.

Problems in Supabase, Cloudflare or a dependency belong with them; if one affects Split Shot in a specific way, say so here too.

Only the latest code on `main` is supported. If you run your own copy, update it as described in [Upgrading](https://hugohakem.github.io/split-shot/upgrading/).
