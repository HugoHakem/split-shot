---
title: Configuration
description: Every setting of a Split Shot copy, where it lives, and how to change it.
---

Split Shot has three kinds of settings: two values built into the website, one server-wide rule in
the database, and a few settings per group.

## Website (build time)

Read when the site is built, so change them in your host's settings and rebuild. All are public by
design: row-level security in the database decides what each person can see and do.

| Variable                          | What it is                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `PUBLIC_SUPABASE_URL`             | The project's API URL, from **Project Settings → API**, e.g. `https://abcdefghijkl.supabase.co` |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The project's publishable (anon) key, from the same page                     |
| `PUBLIC_PRIVACY_CONTACT` (optional) | Who runs this copy and how to reach them, shown on the privacy page (`/privacy`), e.g. `Ada Lovelace, ada@example.org` |
| `PUBLIC_DATA_REGION` (optional) | Where the Supabase project stores data, for the privacy page, e.g. `the EU (Frankfurt)` |
| `PUBLIC_SITE_URL` (optional) | The site's own address, e.g. `https://coffee.example.org`: shared links then show the Split Shot preview image, which needs a full address |

**Never** put the `service_role` key or any secret key here. Locally, put them in `.env.local`
(see `.env.example`).

## Who can create groups (server)

One row in `public.settings`, enforced by the database whatever the website does. Change it in the
Supabase **SQL editor**.

| `group_creation` | Who can start a group                                                         |
| ---------------- | ----------------------------------------------------------------------------- |
| `open` (default) | Anyone with the link                                                          |
| `allowlist`      | Only people whose **confirmed** email is listed in `group_creation_allowlist` |
| `closed`         | Nobody; people can still join existing groups through invite links            |

```sql
-- Only these people, or anyone at these domains (a whole domain starts with @):
update public.settings
set group_creation = 'allowlist',
    group_creation_allowlist = '{@example.org, someone@gmail.com}';

-- Back to open:
update public.settings set group_creation = 'open';
```

### Letting someone start a group

With `allowlist`, you can add people without any SQL, from the Supabase dashboard:

1. Open **Table Editor** and pick the `settings` table (one row).
2. Edit the `group_creation_allowlist` cell: add their email (`friend@gmail.com`) or a whole
   domain (`@example.org`), and save.

They then tap **Start a group** in the app. As the list is checked against a *confirmed* email,
the app asks them to confirm theirs first, with a 6-digit code, and creates the group right
after. Anyone not on the list is told how to join a group by invite link or run their own copy.

## Each group

Set in the app by the group's owner or whoever runs the pot:

| Setting               | Where                          | Notes                                                                                   |
| --------------------- | ------------------------------ | --------------------------------------------------------------------------------------- |
| Name                  | Start screen                   | No screen to rename yet; see below                                                       |
| Invite link           | Profile (owner)                | A new invite link stops the old one working                                              |
| Currency              | Start screen, then Profile (owner) | Fixed once the first purchase or top-up is recorded. Currencies with cents only     |
| How to pay the pot    | Pot (whoever runs it)          | A PayPal.me handle, or written instructions                                              |
| Who runs the pot      | Pot (whoever runs it)          | Handing it over keeps the history                                                        |
| Owner                 | Profile (owner)                | After 30 days without the owner opening the app, whoever runs the pot can take over      |

A few rarely changed values have no screen yet; change them in the SQL editor for one group:

| Column           | Default         | Used for                                                     |
| ---------------- | --------------- | ------------------------------------------------------------ |
| `grams_per_unit` | `9`             | Grams of coffee in a single shot (a double is twice that), to estimate a bag's yield (4–30) |
| `ml_per_portion` | `150`           | Millilitres of milk per portion, to estimate a carton's yield (20–500) |
| `timezone`       | `Europe/London` | Where a day ends (same-day undo) and a month ends (the league) |

```sql
update public.groups
set grams_per_unit = 8, timezone = 'Europe/Paris'
where name = 'Your group';

-- Renaming a group:
update public.groups set name = 'New name' where name = 'Your group';
```

## Sign-in and email

Set in the Supabase dashboard under **Authentication**: anonymous sign-ins on, email confirmation on,
the site URL and redirect URLs, and the 6-digit code email templates. [Run your own](../self-hosting/#2-configure-sign-in)
walks through each.
