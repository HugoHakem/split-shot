---
title: Upgrading
description: Take new versions of Split Shot, apply database changes, back up, and keep a free project awake.
---

## The website

If you deployed with the Netlify button, your copy is a fork on GitHub. To take a new version, open
your fork on GitHub and choose **Sync fork**; Netlify rebuilds on its own. Elsewhere, pull the latest
version and rebuild:

```sh
git pull
pnpm install
pnpm build   # then publish build/
```

Installed apps update themselves the next time they are opened after the new version is live.

## The database

Database changes come as new numbered files in
[`supabase/migrations/`](https://github.com/HugoHakem/split-shot/tree/main/supabase/migrations),
never as edits to old ones. Apply the ones you don't have yet, **in order**, **before** deploying the
website that needs them:

- with the Supabase CLI: `supabase link --project-ref <your-ref>` once, then `supabase db push`, which
  applies only what's missing; or
- in the dashboard's **SQL editor**, run each new file in turn.

Release notes say when a version needs a database change.

## Backups

Supabase backs up paid projects daily. On the free tier, export from time to time: **Database →
Backups** in the dashboard, or `supabase db dump -f backup.sql` with the CLI.

## Keep it awake

Free Supabase projects pause after about a week without any activity, for example over a holiday.
Nothing is lost, and you can restore the project from the dashboard, but the app stops working until
you do.

The repository includes a GitHub Action, `.github/workflows/keep-alive.yml`, that calls a harmless
database function twice a week. To turn it on in your fork, add two repository **variables** under
**Settings → Secrets and variables → Actions → Variables**:

| Variable                   | Value                                         |
| -------------------------- | --------------------------------------------- |
| `SUPABASE_URL`             | `https://<project>.supabase.co`               |
| `SUPABASE_PUBLISHABLE_KEY` | The publishable key (already public in the app) |

Without them, the job is skipped.
