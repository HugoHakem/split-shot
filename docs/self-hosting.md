# Run your own Split Shot

Every lab can run its own copy of Split Shot: a static website plus a Supabase project. Both fit in free tiers for a lab-sized group. This guide takes about 20 minutes.

## 1. Create the database

1. Create a project at [supabase.com](https://supabase.com). Pick a region close to your lab.
2. Apply the database setup. Either:
   - with the [Supabase CLI](https://supabase.com/docs/guides/local-development): `supabase link --project-ref <your-ref>` then `supabase db push`, or
   - in the dashboard's **SQL editor**, paste the whole of [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql) and run it.

   This creates the tables, the row-level security rules, the functions the app calls, and two nightly clean-up jobs (deleted groups after 30 days, unused anonymous accounts after a week). The `pg_cron` extension it uses is available on every Supabase project.

## 2. Configure sign-in

In the Supabase dashboard, under **Authentication**:

- **Sign In / Providers**: turn on **Allow anonymous sign-ins**. People join through an invite link and pick a name; no account is needed.
- **Email**: keep the email provider on and **Confirm email** on. Email is optional in the app, used by the owner and whoever runs the pot to sign back in on a new phone.
- **URL Configuration**: set the **Site URL** to your app's address (for example `https://coffee.your-lab.org`), and add it to **Redirect URLs** as `https://coffee.your-lab.org/**`.
- **Emails → Templates**: replace **Magic link** and **Change email address** with the templates in [`supabase/templates/`](../supabase/templates). They send a 6-digit code instead of a link: a link would open in the browser, not in the app installed on the phone's home screen.

For more than a handful of emails a day, set up your own SMTP server under **Emails → SMTP settings** (Supabase's built-in sender is rate-limited).

## 3. Deploy the app

### On Netlify (one click)

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/HugoHakem/coffee-tracker)

Netlify copies the repository to your GitHub account, builds it with the settings in [`netlify.toml`](../netlify.toml), and asks for two values from **Project Settings → API** in Supabase:

| Variable                          | Value                                                  |
| --------------------------------- | ------------------------------------------------------ |
| `PUBLIC_SUPABASE_URL`             | The project URL, e.g. `https://abcdefghijkl.supabase.co` |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The publishable (anon) key                             |

Both are public by design: they are built into the website, and row-level security in the database decides what each person can see and do. **Never** use the `service_role` or a secret key here.

### On any other static host

```sh
pnpm install
PUBLIC_SUPABASE_URL=… PUBLIC_SUPABASE_PUBLISHABLE_KEY=… pnpm build
```

Then publish the `build/` folder. Two things matter:

- **Every path must serve `200.html`**, so the app's own router handles it (Netlify reads `static/_redirects`; elsewhere, configure a "single-page app" fallback).
- **`/sw.js` must not be cached**, or installed apps would never update. Hashed files under `/_app/immutable/` can be cached forever.

The values are read at build time: after changing them, rebuild.

## 4. Choose who can create groups

By default anyone with the link can start a group. To restrict it, run in the SQL editor:

```sql
-- Only people whose confirmed email is listed (whole domains start with @):
update public.settings
set group_creation = 'allowlist', group_creation_allowlist = '{@your-lab.org, someone@gmail.com}';

-- Nobody can create new groups (people can still join existing ones):
update public.settings set group_creation = 'closed';
```

The database enforces this; the website cannot override it.

## 5. Keep it running

- **Free Supabase projects pause** after about a week without any activity. They can be restored from the dashboard without losing data. A lab using the app daily will not hit this.
- **Updates**: pull the latest version and redeploy. Schema changes after the first release come as new numbered files in `supabase/migrations/`; apply them in order (`supabase db push` does this).
- **Backups**: Supabase backs up paid projects daily. On the free tier, export from time to time (**Database → Backups**, or `supabase db dump`).
