---
title: "Run your own"
description: "Deploy your own Split Shot: a Supabase project and a static website, both on free tiers."
---

Any group can run its own copy of Split Shot: a static website plus a Supabase project. Both fit in free tiers for a group of any reasonable size. This guide takes about 20 minutes.

## 1. Create the database

1. Create a project at [supabase.com](https://supabase.com). Pick a region close to your group; for a group in Europe or the UK, an EU or UK region keeps personal data under the same rules (GDPR).
2. Apply the database setup. Either:
   - with the [Supabase CLI](https://supabase.com/docs/guides/local-development): `supabase link --project-ref <your-ref>` then `supabase db push`, or
   - in the dashboard's **SQL editor**, paste the whole of [`supabase/migrations/0001_init.sql`](https://github.com/HugoHakem/split-shot/blob/main/supabase/migrations/0001_init.sql) and run it.

   This creates the tables, the row-level security rules, the functions the app calls, and two nightly clean-up jobs (deleted groups after 30 days, unused anonymous accounts after a week). The `pg_cron` extension it uses is available on every Supabase project.

## 2. Configure sign-in

In the Supabase dashboard, under **Authentication**:

- **Sign In / Providers**: turn on **Allow anonymous sign-ins**. People join through an invite link and pick a name; no account is needed.
- **Email**: keep the email provider on and **Confirm email** on. Email is optional in the app, used by the owner, whoever runs the pot and any member who adds one to sign back in on a new phone (the invite link alone cannot take their place).
- **Email → Email OTP Expiration**: 600 seconds (10 minutes) is plenty for a 6-digit code.
- **Sign In / Providers**: leave **Allow manual linking** off; the app does not use it.
- **URL Configuration**: set the **Site URL** to your app's address (for example `https://coffee.example.org`), and add it to **Redirect URLs** as `https://coffee.example.org/**`.
- **Emails → Templates**: replace **Magic link** and **Change email address** with the templates in [`supabase/templates/`](https://github.com/HugoHakem/split-shot/blob/main/supabase/templates). They send a 6-digit code instead of a link: a link would open in the browser, not in the app installed on the phone's home screen.

Under **Integrations → Data API**, the app needs only the `public` schema; you can turn off GraphQL, which it does not use. If fake groups ever appear, turn on CAPTCHA protection under **Authentication → Attack Protection**. Supabase already limits sign-ins per IP address (**Authentication → Rate Limits**), and the database limits what one person can do in a day (15 coffees, 3 name changes, 3 new groups, 10 groups in all, and so on: `internal.daily_limit` in the migration), so a script cannot flood a group.

For real use, set up your own email provider under **Emails → SMTP settings**. Supabase's built-in sender is meant for testing: it only delivers to members of your Supabase team, 2 emails an hour. Any SMTP service works; the usual ones (Resend, Postmark, Amazon SES) want a domain of your own. Without one, a Gmail account does it for free:

1. Create a Gmail account for your copy (a university or work Google account usually can't do step 2).
2. Turn on **2-Step Verification**, then create an **App password** (Google Account → Security → App passwords).
3. In Supabase, fill in host `smtp.gmail.com`, port `465`, the Gmail address as username and sender, the app password, and a sender name such as *Split Shot*.

Gmail sends up to about 500 emails a day, plenty for a group. Saving SMTP settings raises Supabase's limit to 30 emails an hour.

## 3. Deploy the app

### On Cloudflare

Free, with no limit on what your group uses it for. The site runs as a Cloudflare Worker that only serves the built files ([`wrangler.jsonc`](https://github.com/HugoHakem/split-shot/blob/main/wrangler.jsonc)).

1. Fork [the repository](https://github.com/HugoHakem/split-shot) to your GitHub account.
2. In the Cloudflare dashboard, open **Workers & Pages → Create → Import a repository**, and pick your fork. Keep the project name `split-shot`, or change `name` in `wrangler.jsonc` to match.
3. Set **Build command** to `pnpm build`, and keep **Deploy command** as `npx wrangler deploy`.
4. Under **Settings → Build → Variables and secrets**, add the variables below as plain text, plus `PNPM_VERSION` = `10.13.1` (the version in `package.json`, which Cloudflare doesn't read). They must be *build* variables: they are built into the website. Then retry the build. The first two come from **Project Settings → API** in Supabase:

| Variable                          | Value                                                  |
| --------------------------------- | ------------------------------------------------------ |
| `PUBLIC_SUPABASE_URL`             | The project URL, e.g. `https://abcdefghijkl.supabase.co` |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The publishable (anon) key                             |
| `PUBLIC_PRIVACY_CONTACT` (optional) | Your name and email, for the privacy page (step 5)    |
| `PUBLIC_DATA_REGION` (optional) | Your Supabase project's region, e.g. `the EU (Frankfurt)` |
| `PUBLIC_SITE_URL` (optional) | Your site's address, for the image shown when someone shares a link |

All are public by design: they are built into the website, and row-level security in the database decides what each person can see and do. **Never** use the `service_role` or a secret key here.

### On any other static host

```sh
pnpm install
PUBLIC_SUPABASE_URL=… PUBLIC_SUPABASE_PUBLISHABLE_KEY=… pnpm build   # plus the optional privacy settings
```

Then publish the `build/` folder. Two things matter:

- **The app's paths must serve `200.html`**, so the app's own router handles them, while the landing page (`index.html`), `guide.html` and `privacy.html` are served as they are, and unknown paths get `404.html`. [`static/_redirects`](https://github.com/HugoHakem/split-shot/blob/main/static/_redirects) lists them in Cloudflare's format; elsewhere, set up the same.
- **`/sw.js` must not be cached**, or installed apps would never update. Hashed files under `/_app/immutable/` can be cached forever.

The values are read at build time: after changing them, rebuild.

## 4. Choose who can create groups

By default anyone with the link can start a group. To restrict it to listed emails or domains, or to
turn it off, see [Configuration](../configuration/#who-can-create-groups-server). The database
enforces it; the website cannot override it.

## 5. Your privacy page

The app has a privacy page (`/privacy`) explaining what is kept and how people can delete their account. As whoever runs the copy, you are responsible for the data under rules like the GDPR, so set `PUBLIC_PRIVACY_CONTACT` (your name and an email) and `PUBLIC_DATA_REGION` (your Supabase region) so the page names you and says where the data lives ([Configuration](../configuration/)). If you set up an email provider, it handles members' email addresses too: mention it to your group.

## 6. If you change the code

Split Shot is under the [AGPL-3.0](https://github.com/HugoHakem/split-shot/blob/main/LICENSE): running a modified copy is fine, but its users must be able to get the source of what they use. Publish your copy (a public fork is enough) and point `REPO_URL` in `src/lib/links.ts` at it, since the app links there as its source code.

The name and visuals are not part of the licence: if you offer a modified version beyond your own group, or use it commercially, rename it and replace the wordmark, icon, opening drawings and latte art. See [Name and visuals](https://github.com/HugoHakem/split-shot#name-and-visuals).

## 7. Keep it running

Taking new versions, applying database changes, backups, and keeping a free project from pausing
are covered in [Upgrading](../upgrading/).
