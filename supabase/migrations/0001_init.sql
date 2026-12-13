-- Split Shot — database setup (v2).
--
-- One readable file for a fresh project. After the first release, every schema
-- change goes into a new numbered migration (0002_…), never into this file.
--
-- Principles
--   * A person can be in several groups (as in Spliit or Tricount). Each request
--     from the app names the group it is for in the `x-group-id` header; every
--     read and write is then scoped to that group (internal.requested_group).
--   * Tables are READ-ONLY for users (row-level security scopes reads to their
--     own group). Every change goes through a `security definer` function below,
--     which checks permissions and writes the audit trail.
--   * Money follows an expense-sharing model (as in Spliit): an *entry* has a
--     payer and is split over participants by *shares*. The group's pot is a
--     participant like any member. Balances are always computed, never stored.
--   * Amounts are integer cents.
--
-- Sections
--   1. Extensions and schemas
--   2. Tables
--   3. Internal helpers (not exposed through the API)
--   4. Row-level security (read access)
--   5. Group functions
--   6. Pot and payment functions
--   7. Supply functions (beans and milk)
--   8. Logging (coffee and milk)
--   9. Read functions (balances, pot, invite preview)
--  10. Scheduled cleanup jobs

-- ───────────────────────────────────────────────────────────────────────────
-- 1. Extensions and schemas
-- ───────────────────────────────────────────────────────────────────────────

create extension if not exists pg_cron;

-- Helpers that must not be callable through the API.
create schema if not exists internal;
revoke all on schema internal from public;

-- ───────────────────────────────────────────────────────────────────────────
-- 2. Tables
-- ───────────────────────────────────────────────────────────────────────────

-- Deployment-wide settings (one row). Set during setup, e.g.
--   update public.settings set group_creation = 'allowlist',
--     group_creation_allowlist = '{example.org}';
create table public.settings (
  id boolean primary key default true check (id),
  -- open: anyone can create a group; allowlist: only signed-in users whose email
  -- or email domain is listed; closed: nobody (join existing groups only).
  group_creation text not null default 'open'
    check (group_creation in ('open', 'allowlist', 'closed')),
  group_creation_allowlist text[] not null default '{}'
);
insert into public.settings default values;

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  invite_code text not null unique,
  currency text not null default 'GBP' check (currency ~ '^[A-Z]{3}$'),
  -- Grams of coffee in a single shot; used to estimate a bag's yield.
  grams_per_unit numeric(4, 1) not null default 9 check (grams_per_unit between 4 and 30),
  -- Millilitres of milk in one portion; used to estimate a carton's yield.
  ml_per_portion smallint not null default 150 check (ml_per_portion between 20 and 500),
  -- Calendar day boundaries (same-day undo, monthly league).
  timezone text not null default 'Europe/London',
  -- How members top up the pot.
  pot_method text not null default 'paypal' check (pot_method in ('paypal', 'other')),
  paypal_handle text check (paypal_handle ~ '^[A-Za-z0-9._-]{1,40}$'),
  pot_instructions text check (char_length(pot_instructions) <= 280),
  treasurer_id uuid, -- participant (the pot's keeper); foreign key added below
  -- Whether the group keeps a pot. Without one, members pay each other back
  -- directly (entries of kind payment), as in Splitwise.
  has_pot boolean not null default true,
  created_at timestamptz not null default now(),
  -- Deleted groups can be restored for 30 days, then they are purged.
  deleted_at timestamptz
);

-- Everyone (and everything) that can appear in the ledger: members, and one
-- pot per group. A person who leaves and rejoins gets a new participant row.
create table public.participants (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  kind text not null check (kind in ('member', 'pot')),
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  -- Set when the person deleted their account: they can't be brought back.
  erased_at timestamptz,
  -- A member's own PayPal.me username, so others can pay them directly (groups without a pot).
  paypal_handle text check (paypal_handle ~ '^[A-Za-z0-9._-]{1,40}$'),
  check (kind = 'member' or user_id is null),
  check (kind = 'member' or paypal_handle is null)
);
create unique index participants_one_pot_per_group on public.participants (group_id) where kind = 'pot';
create unique index participants_once_per_group on public.participants (user_id, group_id)
  where kind = 'member' and left_at is null;
create index participants_group_idx on public.participants (group_id);

alter table public.groups
  add constraint groups_treasurer_fk foreign key (treasurer_id)
  references public.participants (id) on delete set null;

-- The day each member last opened the app (a day, not a time), so an absent
-- owner can be replaced. In the internal schema: no member can read another's.
create table internal.last_seen (
  participant_id uuid primary key references public.participants (id) on delete cascade,
  seen_on date not null default current_date
);

-- Money. kind:
--   supply  the purchase of a bag of beans or of milk (paid by the pot or a
--           member); split by units when it is finished
--   top_up  a member puts money in the pot (pending until the treasurer confirms)
--   refund  the pot pays a member back; pending until they confirm it, with
--           the amount that arrived (at once for someone who has left)
--   payment a member pays another back directly (groups without a pot); pending
--           until the one receiving it confirms, with the amount that arrived
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  kind text not null check (kind in ('supply', 'top_up', 'refund', 'payment')),
  paid_by uuid not null references public.participants (id),
  amount_cents integer not null check (amount_cents > 0 and amount_cents <= 1000000),
  method text check (method in ('paypal', 'other')),
  note text check (char_length(note) <= 200),
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'rejected')),
  created_by uuid not null references public.participants (id),
  created_at timestamptz not null default now(),
  decided_by uuid references public.participants (id),
  decided_at timestamptz,
  reversed_at timestamptz,
  reversed_by uuid references public.participants (id),
  reversal_note text check (char_length(reversal_note) <= 200)
);
create index entries_group_idx on public.entries (group_id, created_at desc);

-- Who an entry is for. Either `shares` (the rest of the amount is split in
-- proportion) or a fixed amount in cents (used to freeze a leaver's share of an
-- open bag at its estimate).
create table public.entry_shares (
  entry_id uuid not null references public.entries (id) on delete cascade,
  participant_id uuid not null references public.participants (id),
  shares integer check (shares > 0),
  fixed_cents integer check (fixed_cents >= 0),
  primary key (entry_id, participant_id),
  check ((shares is null) <> (fixed_cents is null))
);

-- What the group consumes and pays for: bags of beans and milk. size is in
-- grams (beans) or millilitres (milk). Several of a kind can be open at once.
create table public.supplies (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  kind text not null check (kind in ('beans', 'milk')),
  entry_id uuid not null unique references public.entries (id),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  roaster text check (char_length(roaster) <= 80),
  origin text check (char_length(origin) <= 80),
  size integer not null check (size between 50 and 10000),
  price_cents integer not null check (price_cents > 0),
  opened_at timestamptz not null default now(),
  -- The bag is empty but its beans are in the grinder's tank, still being ground:
  -- it stays open (logged from, split when finished), shown apart on the Shelf.
  in_grinder_at timestamptz,
  finished_at timestamptz,
  finished_by uuid references public.participants (id),
  voided_at timestamptz,
  voided_by uuid references public.participants (id),
  check (kind = 'beans' or (roaster is null and origin is null)),
  check (kind = 'beans' or in_grinder_at is null)
);
create index supplies_group_idx on public.supplies (group_id, opened_at desc);

-- One row per tap. A coffee is 1 or 2 shot units from a bag of beans; milk is
-- one portion, from a milk supply or from none (a group that doesn't buy milk
-- together still sees who takes it).
create table public.logs (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  participant_id uuid not null references public.participants (id),
  kind text not null check (kind in ('coffee', 'milk')),
  supply_id uuid references public.supplies (id),
  units smallint not null,
  logged_at timestamptz not null default now(),
  voided_at timestamptz,
  check (supply_id is not null and ((kind = 'coffee' and units in (1, 2)) or (kind = 'milk' and units = 1)))
);
create index logs_group_idx on public.logs (group_id, logged_at desc);
create index logs_supply_idx on public.logs (supply_id) where voided_at is null;
create index logs_participant_idx on public.logs (participant_id, logged_at desc) where voided_at is null;

-- Ratings and tasting notes, for beans.
create table public.bean_votes (
  supply_id uuid not null references public.supplies (id) on delete cascade,
  participant_id uuid not null references public.participants (id),
  rating smallint not null check (rating between 1 and 5),
  updated_at timestamptz not null default now(),
  primary key (supply_id, participant_id)
);

-- A bag's tasting notes, five at most (toggle_bean_note): those printed on the
-- bag (on_bag, given when it is added) and words members add. Lower case.
create table public.bag_notes (
  supply_id uuid not null references public.supplies (id) on delete cascade,
  note text not null check (note = lower(note) and note ~ '^[[:alpha:]][[:alpha:] ''-]{0,19}$'),
  on_bag boolean not null default false,
  added_by uuid references public.participants (id),
  primary key (supply_id, note)
);

-- Who tastes which of a bag's notes: picking a note is agreeing with it.
create table public.bean_notes (
  supply_id uuid not null,
  participant_id uuid not null references public.participants (id),
  note text not null,
  primary key (supply_id, participant_id, note),
  foreign key (supply_id, note) references public.bag_notes (supply_id, note) on delete cascade
);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  actor_id uuid references public.participants (id),
  action text not null,
  target_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index audit_events_group_idx on public.audit_events (group_id, created_at desc);
create index audit_events_actor_idx on public.audit_events (actor_id, action, created_at desc);

-- Nobody writes to tables directly; reads are granted below and filtered by RLS.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
revoke select on public.settings from authenticated;

-- ───────────────────────────────────────────────────────────────────────────
-- 3. Internal helpers
-- ───────────────────────────────────────────────────────────────────────────

-- The group the request is for: the app sends it in the `x-group-id` header
-- (PostgREST exposes request headers to the database). Null when absent or not
-- a uuid. It only narrows the caller's own memberships, so it grants nothing.
create function internal.requested_group()
returns uuid
language sql stable set search_path = ''
as $$
  select case when h ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then h::uuid end
  from (select current_setting('request.headers', true)::json ->> 'x-group-id' as h) r
$$;

-- The caller's active memberships, narrowed to the requested group if any.
create function internal.my_memberships()
returns setof public.participants
language sql stable security definer set search_path = ''
as $$
  select p.*
  from public.participants p
  join public.groups g on g.id = p.group_id
  where p.user_id = auth.uid() and p.kind = 'member' and p.left_at is null
    and g.deleted_at is null
    and (internal.requested_group() is null or p.group_id = internal.requested_group())
$$;

-- A currency the app can show: three letters, with cents (no yen-like
-- currencies, since amounts are stored in hundredths).
create function internal.clean_currency(p_currency text)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := upper(btrim(coalesce(p_currency, '')));
begin
  if v not in ('GBP', 'EUR', 'USD', 'CHF', 'CAD', 'AUD', 'NZD', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'INR', 'BRL', 'MXN', 'ZAR') then
    raise exception 'This currency is not supported.' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- The caller's membership in the group the request is for (or an error). With
-- no group named, a person in a single group needs nothing more.
create function internal.me()
returns public.participants
language plpgsql stable security definer set search_path = ''
as $$
declare
  v public.participants;
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '28000';
  end if;
  select count(*) into v_count from internal.my_memberships();
  if v_count = 0 then
    raise exception 'You are not in a group.' using errcode = 'P0002';
  elsif v_count > 1 then
    raise exception 'Choose a group first.' using errcode = '22023';
  end if;
  select * into v from internal.my_memberships();
  return v;
end;
$$;

-- The pot participant of a group.
create function internal.pot_of(p_group uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$ select id from public.participants where group_id = p_group and kind = 'pot' $$;

-- The pot's keeper (treasurer_id), or the owner when nobody keeps it. Refused
-- when the group has no pot.
create function internal.assert_treasurer(p_me public.participants)
returns void
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_treasurer uuid;
  v_has_pot boolean;
begin
  select treasurer_id, has_pot into v_treasurer, v_has_pot from public.groups where id = p_me.group_id;
  if not v_has_pot then
    raise exception 'This group has no pot: people pay each other back.' using errcode = '22023';
  end if;
  if p_me.id = v_treasurer or (v_treasurer is null and p_me.role = 'owner') then
    return;
  end if;
  raise exception 'Only the treasurer can do this.' using errcode = '42501';
end;
$$;

create function internal.assert_owner(p_me public.participants)
returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if p_me.role <> 'owner' then
    raise exception 'Only the group owner can do this.' using errcode = '42501';
  end if;
end;
$$;

create function internal.audit(p_group uuid, p_actor uuid, p_action text, p_target uuid, p_details jsonb default '{}')
returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_events (group_id, actor_id, action, target_id, details)
  values (p_group, p_actor, p_action, p_target, coalesce(p_details, '{}'));
$$;

-- Limits against floods (a script calling the API in a loop): how many times a
-- member did something in the last 24 hours, from the activity log. Generous for
-- real use; errcode 54000 (program_limit_exceeded).
create function internal.daily_limit(p_actor uuid, p_action text, p_max integer, p_message text)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select count(*) from public.audit_events
      where actor_id = p_actor and action = p_action and created_at > now() - interval '1 day') >= p_max then
    raise exception '%', p_message using errcode = '54000';
  end if;
end;
$$;

-- The groups an account is in: ten at most, however many it starts or joins.
create function internal.membership_limit()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select count(*) from public.participants
      where user_id = auth.uid() and kind = 'member' and left_at is null) >= 10 then
    raise exception 'You''re in ten groups already: leave one first.' using errcode = '54000';
  end if;
end;
$$;

create function internal.new_invite_code()
returns text
language sql volatile set search_path = ''
as $$ select substr(replace(gen_random_uuid()::text, '-', ''), 1, 10) $$;

create function internal.clean_name(p_name text, p_max integer)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := btrim(coalesce(p_name, ''));
begin
  if char_length(v) = 0 or char_length(v) > p_max then
    raise exception 'Please enter a name of 1 to % characters.', p_max using errcode = '22023';
  end if;
  return v;
end;
$$;

-- How much of each entry each participant consumed, in cents.
-- Fixed amounts are taken first; the rest is split by shares with the
-- largest-remainder method, so every entry's allocations add up exactly.
-- A supply only has share rows once it is finished (leavers' fixed rows
-- excepted), so an open supply's cost is not yet allocated.
create function internal.allocations(p_group uuid)
returns table (entry_id uuid, participant_id uuid, cents bigint)
language sql stable security definer set search_path = ''
as $$
  with live as (
    select e.id, e.amount_cents
    from public.entries e
    where e.group_id = p_group and e.status = 'confirmed' and e.reversed_at is null
  ),
  fixed as (
    select s.entry_id, s.participant_id, s.fixed_cents::bigint as cents
    from public.entry_shares s join live l on l.id = s.entry_id
    where s.fixed_cents is not null
  ),
  remaining as (
    select l.id as entry_id,
           -- Whole cents (sum() of bigint is numeric, which would skip the largest remainder below).
           greatest(l.amount_cents - coalesce((select sum(f.cents) from fixed f where f.entry_id = l.id), 0), 0)::bigint as cents
    from live l
  ),
  prop as (
    select s.entry_id, s.participant_id, s.shares::bigint as shares, r.cents as remaining,
           sum(s.shares) over (partition by s.entry_id) as total
    from public.entry_shares s join remaining r on r.entry_id = s.entry_id
    where s.shares is not null
  ),
  base as (
    select entry_id, participant_id, remaining,
           (remaining * shares) / total as base,
           (remaining * shares) % total as rest
    from prop
  ),
  ranked as (
    select entry_id, participant_id, base,
           row_number() over (partition by entry_id order by rest desc, participant_id) as rank,
           remaining - sum(base) over (partition by entry_id) as leftover
    from base
  )
  select entry_id, participant_id, base + case when rank <= leftover then 1 else 0 end
  from ranked
  union all
  select entry_id, participant_id, cents from fixed
$$;

-- Units a supply should give: shots from beans (weight / grams per single shot),
-- portions from milk (volume / millilitres per portion).
create function internal.expected_units(p_supply public.supplies, p_group public.groups)
returns integer
language sql immutable set search_path = ''
as $$
  select greatest(1, floor(p_supply.size::numeric
    / case p_supply.kind when 'beans' then p_group.grams_per_unit else p_group.ml_per_portion end))::integer
$$;

-- Estimated cost of one unit from an open supply: price / expected units.
create function internal.estimated_unit_cents(p_supply public.supplies, p_group public.groups)
returns numeric
language sql immutable set search_path = ''
as $$ select p_supply.price_cents::numeric / internal.expected_units(p_supply, p_group) $$;

-- Each participant's running estimate on open supplies (units not yet frozen).
create function internal.open_estimates(p_group uuid)
returns table (participant_id uuid, units bigint, cents bigint)
language sql stable security definer set search_path = ''
as $$
  select l.participant_id,
         sum(l.units)::bigint,
         round(sum(l.units * internal.estimated_unit_cents(s, g)))::bigint
  from public.logs l
  join public.supplies s on s.id = l.supply_id
  join public.groups g on g.id = s.group_id
  where l.group_id = p_group and l.voided_at is null
    and s.finished_at is null and s.voided_at is null
    and not exists (
      select 1 from public.entry_shares es
      where es.entry_id = s.entry_id and es.participant_id = l.participant_id and es.fixed_cents is not null
    )
  group by l.participant_id
$$;

-- Freeze a participant's share of every open supply at its current estimate
-- (used when they leave the group mid-bag).
create function internal.freeze_open_shares(p_participant uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.entry_shares (entry_id, participant_id, fixed_cents)
  select s.entry_id, l.participant_id,
         round(sum(l.units * internal.estimated_unit_cents(s, g)))::integer
  from public.logs l
  join public.supplies s on s.id = l.supply_id
  join public.groups g on g.id = s.group_id
  where l.participant_id = p_participant and l.voided_at is null
    and s.finished_at is null and s.voided_at is null
  group by s.entry_id, l.participant_id
  on conflict (entry_id, participant_id) do nothing
$$;

-- Ledger balance per participant: paid minus consumed (cents).
create function internal.balances(p_group uuid)
returns table (participant_id uuid, paid_cents bigint, consumed_cents bigint, balance_cents bigint)
language sql stable security definer set search_path = ''
as $$
  with paid as (
    select paid_by as participant_id, sum(amount_cents)::bigint as cents
    from public.entries
    where group_id = p_group and status = 'confirmed' and reversed_at is null
    group by paid_by
  ),
  consumed as (
    select a.participant_id, sum(a.cents)::bigint as cents
    from internal.allocations(p_group) a
    group by a.participant_id
  )
  select p.id, coalesce(pd.cents, 0), coalesce(c.cents, 0), coalesce(pd.cents, 0) - coalesce(c.cents, 0)
  from public.participants p
  left join paid pd on pd.participant_id = p.id
  left join consumed c on c.participant_id = p.id
  where p.group_id = p_group
$$;

-- Balances on finished supplies only (what settling up goes by): an open
-- supply is left out entirely, its buyer not yet credited and its drinkers not
-- yet charged. They add up to zero across the group.
create function internal.settled_balances(p_group uuid)
returns table (participant_id uuid, cents bigint)
language sql stable security definer set search_path = ''
as $$
  with open_entries as (
    select s.entry_id from public.supplies s
    where s.group_id = p_group and s.finished_at is null and s.voided_at is null
  ),
  paid as (
    select e.paid_by as participant_id, sum(e.amount_cents)::bigint as cents
    from public.entries e
    where e.group_id = p_group and e.status = 'confirmed' and e.reversed_at is null
      and e.id not in (select entry_id from open_entries)
    group by e.paid_by
  ),
  consumed as (
    select a.participant_id, sum(a.cents)::bigint as cents
    from internal.allocations(p_group) a
    where a.entry_id not in (select entry_id from open_entries)
    group by a.participant_id
  )
  select p.id, coalesce(pd.cents, 0) - coalesce(c.cents, 0)
  from public.participants p
  left join paid pd on pd.participant_id = p.id
  left join consumed c on c.participant_id = p.id
  where p.group_id = p_group
$$;

-- The pot's cash: what came in (confirmed top-ups) minus what it paid out
-- (bags bought from it, pay-backs). A bag bought from the pot counts as paid
-- at once, even while open.
create function internal.pot_cash(p_group uuid)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select coalesce((select sum(a.cents) from internal.allocations(p_group) a
                   where a.participant_id = internal.pot_of(p_group)), 0)::bigint
       - coalesce((select sum(e.amount_cents) from public.entries e
                   where e.group_id = p_group and e.paid_by = internal.pot_of(p_group)
                     and e.status = 'confirmed' and e.reversed_at is null), 0)::bigint
$$;

revoke all on all functions in schema internal from public;

-- ───────────────────────────────────────────────────────────────────────────
-- 4. Row-level security (read access)
-- ───────────────────────────────────────────────────────────────────────────

-- The caller's group id, or null. Used by every read policy.
-- The group row-level security scopes reads to: the requested one, or the
-- caller's only group. Null when they are in several and named none.
create function public.my_group_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select case when count(*) = 1 then min(m.group_id::text)::uuid end
  from internal.my_memberships() m
$$;

-- Every group the caller is in, for the group switcher (ignores the header).
create function public.get_my_groups()
returns table (group_id uuid, name text, invite_code text, display_name text, joined_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.name, g.invite_code, p.display_name, p.joined_at
  from public.participants p
  join public.groups g on g.id = p.group_id
  where p.user_id = auth.uid() and p.kind = 'member' and p.left_at is null
    and g.deleted_at is null
  order by lower(g.name), g.id
$$;

alter table public.settings enable row level security;
alter table public.groups enable row level security;
alter table public.participants enable row level security;
alter table public.entries enable row level security;
alter table public.entry_shares enable row level security;
alter table public.supplies enable row level security;
alter table public.logs enable row level security;
alter table public.bean_votes enable row level security;
alter table public.bag_notes enable row level security;
alter table public.bean_notes enable row level security;
alter table public.audit_events enable row level security;

create policy groups_read on public.groups for select to authenticated
  using (id = (select public.my_group_id()));
create policy participants_read on public.participants for select to authenticated
  using (group_id = (select public.my_group_id()));
create policy entries_read on public.entries for select to authenticated
  using (group_id = (select public.my_group_id()));
create policy entry_shares_read on public.entry_shares for select to authenticated
  using (exists (select 1 from public.entries e where e.id = entry_id and e.group_id = (select public.my_group_id())));
create policy supplies_read on public.supplies for select to authenticated
  using (group_id = (select public.my_group_id()));
create policy logs_read on public.logs for select to authenticated
  using (group_id = (select public.my_group_id()));
create policy bean_votes_read on public.bean_votes for select to authenticated
  using (exists (select 1 from public.supplies s where s.id = supply_id and s.group_id = (select public.my_group_id())));
create policy bag_notes_read on public.bag_notes for select to authenticated
  using (exists (select 1 from public.supplies s where s.id = supply_id and s.group_id = (select public.my_group_id())));
create policy bean_notes_read on public.bean_notes for select to authenticated
  using (exists (select 1 from public.supplies s where s.id = supply_id and s.group_id = (select public.my_group_id())));
create policy audit_events_read on public.audit_events for select to authenticated
  using (group_id = (select public.my_group_id()));

-- ───────────────────────────────────────────────────────────────────────────
-- 5. Group functions
-- ───────────────────────────────────────────────────────────────────────────

-- p_pot: whether the group keeps a pot (its creator keeps it), or members pay
-- each other back directly.
create function public.create_group(
  p_name text, p_display_name text, p_currency text default 'GBP', p_pot boolean default true
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_settings public.settings;
  -- Only a confirmed email counts (read from the account, not the token).
  v_email text := lower(coalesce(
    (select u.email from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null), ''));
  v_group uuid;
  v_me uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '28000';
  end if;
  select * into v_settings from public.settings;
  if v_settings.group_creation = 'closed' then
    raise exception 'Creating new groups is turned off on this server.' using errcode = '42501';
  elsif v_settings.group_creation = 'allowlist' and not exists (
    select 1 from unnest(v_settings.group_creation_allowlist) a(entry)
    where v_email <> ''
      and (v_email = lower(a.entry) or v_email like '%@' || lower(ltrim(a.entry, '@')))
  ) then
    raise exception 'Only allowed email addresses can create groups on this server.' using errcode = '42501';
  end if;
  perform internal.membership_limit();
  if (select count(*) from public.audit_events a join public.participants p on p.id = a.actor_id
      where p.user_id = auth.uid() and a.action = 'group.create'
        and a.created_at > now() - interval '1 day') >= 3 then
    raise exception 'You can start three groups a day.' using errcode = '54000';
  end if;
  insert into public.groups (name, invite_code, currency, has_pot)
  values (internal.clean_name(p_name, 60), internal.new_invite_code(), internal.clean_currency(p_currency),
          coalesce(p_pot, true))
  returning id into v_group;

  insert into public.participants (group_id, kind, display_name) values (v_group, 'pot', 'Pot');
  insert into public.participants (group_id, kind, user_id, display_name, role)
  values (v_group, 'member', auth.uid(), internal.clean_name(p_display_name, 40), 'owner')
  returning id into v_me;

  update public.groups set treasurer_id = v_me where id = v_group and has_pot;
  perform internal.audit(v_group, v_me, 'group.create', v_group);
  return v_group;
end;
$$;

create function public.join_group(p_invite_code text, p_display_name text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_group uuid;
  v_me uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '28000';
  end if;
  select id into v_group from public.groups
  where invite_code = btrim(p_invite_code) and deleted_at is null;
  if v_group is null then
    raise exception 'This invite link is not valid any more.' using errcode = 'P0002';
  end if;
  -- Already in it (a second tap on the invite link): nothing to do.
  if exists (
    select 1 from public.participants
    where group_id = v_group and user_id = auth.uid() and kind = 'member' and left_at is null
  ) then
    return v_group;
  end if;
  perform internal.membership_limit();
  -- Back after leaving or being removed: their old place, name, history and balance.
  select id into v_me from public.participants
  where group_id = v_group and user_id = auth.uid() and kind = 'member' and left_at is not null
  order by left_at desc limit 1;
  if v_me is not null then
    perform internal.rejoin(v_me, v_me, 'member.rejoin');
    return v_group;
  end if;

  insert into public.participants (group_id, kind, user_id, display_name)
  values (v_group, 'member', auth.uid(), internal.clean_name(p_display_name, 40))
  returning id into v_me;
  perform internal.audit(v_group, v_me, 'member.join', v_me);
  return v_group;
end;
$$;

-- Whether an account has a confirmed email (it can sign in from any phone).
create function internal.has_email(p_user uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from auth.users u where u.id = p_user and u.email_confirmed_at is not null) $$;

-- Members of the group behind an invite code, for "I'm already in this group".
-- The invite link is the key to the group (as in Spliit or Tricount), so whoever
-- holds it may see the names. The owner, the treasurer and anyone who added an
-- email cannot be reclaimed this way: they sign in with their email instead.
create function public.get_invite_members(p_invite_code text)
returns table (participant_id uuid, display_name text, reclaimable boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.display_name,
         p.role <> 'owner' and p.id is distinct from g.treasurer_id and not internal.has_email(p.user_id)
  from public.groups g
  join public.participants p on p.group_id = g.id
  where g.invite_code = btrim(p_invite_code) and g.deleted_at is null
    and p.kind = 'member' and p.left_at is null
    and auth.uid() is not null
  order by p.display_name
$$;

-- New phone: take over your own name in the group. Trust-based, like picking
-- "who are you" in Spliit; the move is recorded in the activity history and the
-- old phone loses access. Only for members with no email: the owner, the
-- treasurer and anyone who added an email sign in with it instead, so the
-- invite link alone can never take their place.
create function public.reclaim_member(p_invite_code text, p_participant uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_group public.groups;
  v_member public.participants;
begin
  if auth.uid() is null then
    raise exception 'Not signed in.' using errcode = '28000';
  end if;
  select * into v_group from public.groups
  where invite_code = btrim(p_invite_code) and deleted_at is null;
  if v_group.id is null then
    raise exception 'This invite link is not valid any more.' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.participants
    where group_id = v_group.id and user_id = auth.uid() and kind = 'member' and left_at is null
  ) then
    raise exception 'This phone is already in this group.' using errcode = '23505';
  end if;
  select * into v_member from public.participants
  where id = p_participant and group_id = v_group.id and kind = 'member' and left_at is null
  for update;
  if v_member.id is null then
    raise exception 'Member not found.' using errcode = 'P0002';
  end if;
  if v_member.role = 'owner' or v_member.id = v_group.treasurer_id or internal.has_email(v_member.user_id) then
    raise exception 'This member signs in with their email instead.' using errcode = '42501';
  end if;
  update public.participants set user_id = auth.uid() where id = v_member.id;
  perform internal.audit(v_group.id, v_member.id, 'member.new_device', v_member.id);
  return v_group.id;
end;
$$;

-- Shared by leave_group and remove_member.
create function internal.depart(p_member public.participants, p_actor uuid, p_action text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_active integer;
begin
  select count(*) into v_active from public.participants
  where group_id = p_member.group_id and kind = 'member' and left_at is null;
  if p_member.role = 'owner' and v_active > 1 then
    raise exception 'Hand over ownership before leaving the group.' using errcode = '42501';
  end if;
  perform internal.freeze_open_shares(p_member.id);
  update public.participants set left_at = now() where id = p_member.id;
  update public.groups set treasurer_id = null
  where id = p_member.group_id and treasurer_id = p_member.id;
  perform internal.audit(p_member.group_id, p_actor, p_action, p_member.id);
  -- The last member left: the group enters the 30-day deletion window.
  if v_active = 1 then
    update public.groups set deleted_at = now() where id = p_member.group_id;
  end if;
end;
$$;

-- Someone who left (or was removed) is back: active again, and their share of
-- each bag still open is counted by their shots again rather than frozen at the
-- estimate of the day they left. Bags finished meanwhile stay as they were split.
create function internal.rejoin(p_member uuid, p_actor uuid, p_action text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_group uuid;
begin
  update public.participants set left_at = null
  where id = p_member and kind = 'member' and left_at is not null and erased_at is null
  returning group_id into v_group;
  if v_group is null then
    raise exception 'They can''t be brought back.' using errcode = 'P0002';
  end if;
  delete from public.entry_shares es
  using public.supplies s
  where es.participant_id = p_member and es.fixed_cents is not null
    and s.entry_id = es.entry_id and s.finished_at is null and s.voided_at is null;
  perform internal.audit(v_group, p_actor, p_action, p_member);
end;
$$;

create function public.leave_group()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  perform internal.depart(v_me, v_me.id, 'member.leave');
end;
$$;

-- Delete the caller's account (the right to erasure): leave every group as
-- leave_group does, keep the history under "Former member" so the money still
-- adds up, then delete the sign-in account and its email. Cannot be undone.
-- An owner hands each group with other members to someone first.
create function public.delete_my_account()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_member public.participants;
  v_group text;
begin
  if v_uid is null then
    raise exception 'Not signed in.' using errcode = '28000';
  end if;
  select g.name into v_group
  from public.participants p join public.groups g on g.id = p.group_id
  where p.user_id = v_uid and p.kind = 'member' and p.left_at is null and p.role = 'owner'
    and exists (select 1 from public.participants o
                where o.group_id = p.group_id and o.kind = 'member' and o.left_at is null and o.id <> p.id)
  limit 1;
  if v_group is not null then
    raise exception 'Hand over % to someone before deleting your account.', v_group using errcode = '42501';
  end if;

  for v_member in
    select * from public.participants where user_id = v_uid and kind = 'member' and left_at is null
  loop
    perform internal.depart(v_member, v_member.id, 'member.leave');
  end loop;
  update public.participants set display_name = 'Former member', erased_at = now() where user_id = v_uid;
  -- Unlinks the participants (on delete set null) and removes the email.
  delete from auth.users where id = v_uid;
end;
$$;

create function public.remove_member(p_participant uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_member public.participants;
begin
  perform internal.assert_owner(v_me);
  select * into v_member from public.participants
  where id = p_participant and group_id = v_me.group_id and kind = 'member' and left_at is null;
  if v_member.id is null or v_member.id = v_me.id then
    raise exception 'Member not found.' using errcode = 'P0002';
  end if;
  perform internal.depart(v_member, v_me.id, 'member.remove');
end;
$$;

-- The owner brings back someone who left or was removed (not someone who
-- deleted their account), as if they had rejoined.
create function public.restore_member(p_participant uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_member public.participants;
begin
  perform internal.assert_owner(v_me);
  select * into v_member from public.participants
  where id = p_participant and group_id = v_me.group_id and kind = 'member'
    and left_at is not null and erased_at is null;
  if v_member.id is null then
    raise exception 'They can''t be brought back.' using errcode = 'P0002';
  end if;
  if v_member.user_id is not null and exists (
    select 1 from public.participants
    where group_id = v_me.group_id and user_id = v_member.user_id and kind = 'member' and left_at is null
  ) then
    raise exception 'They are already back in the group.' using errcode = '22023';
  end if;
  perform internal.rejoin(v_member.id, v_me.id, 'member.restore');
end;
$$;

create function public.transfer_ownership(p_participant uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  perform internal.assert_owner(v_me);
  if p_participant = v_me.id then
    raise exception 'You already own this group.' using errcode = '22023';
  end if;
  update public.participants set role = 'owner'
  where id = p_participant and group_id = v_me.group_id and kind = 'member' and left_at is null;
  if not found then
    raise exception 'Member not found.' using errcode = 'P0002';
  end if;
  update public.participants set role = 'member' where id = v_me.id;
  perform internal.audit(v_me.group_id, v_me.id, 'group.transfer_ownership', p_participant);
end;
$$;

create function public.rename_group(p_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  perform internal.daily_limit(v_me.id, 'group.rename', 3, 'The group can be renamed three times a day.');
  perform internal.assert_owner(v_me);
  update public.groups set name = internal.clean_name(p_name, 60) where id = v_me.group_id;
  perform internal.audit(v_me.group_id, v_me.id, 'group.rename', v_me.group_id, jsonb_build_object('name', btrim(p_name)));
end;
$$;

create function public.refresh_invite_code()
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_code text := internal.new_invite_code();
begin
  perform internal.daily_limit(v_me.id, 'group.refresh_invite', 3, 'You can make a new invite link three times a day.');
  perform internal.assert_owner(v_me);
  update public.groups set invite_code = v_code where id = v_me.group_id;
  perform internal.audit(v_me.group_id, v_me.id, 'group.refresh_invite', v_me.group_id);
  return v_code;
end;
$$;

-- Owner: change the currency, only before any money is recorded (amounts
-- already in the ledger would change meaning).
create function public.set_currency(p_currency text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_currency text := internal.clean_currency(p_currency);
begin
  perform internal.daily_limit(v_me.id, 'group.set_currency', 5, 'The currency can change five times a day.');
  perform internal.assert_owner(v_me);
  if exists (select 1 from public.entries where group_id = v_me.group_id) then
    raise exception 'The currency can only change before any money is recorded.' using errcode = '42501';
  end if;
  update public.groups set currency = v_currency where id = v_me.group_id;
  perform internal.audit(v_me.group_id, v_me.id, 'group.set_currency', v_me.group_id,
    jsonb_build_object('currency', v_currency));
end;
$$;

-- The caller opened the app today (at most one write a day).
create function public.mark_seen()
returns void
language sql security definer set search_path = ''
as $$
  insert into internal.last_seen (participant_id) values ((internal.me()).id)
  on conflict (participant_id) do update set seen_on = current_date
  where internal.last_seen.seen_on < current_date
$$;

-- Days since the owner last opened the app, if the caller may take over:
-- the owner has been away 30 days or more, and the caller runs the pot (or,
-- when the owner also ran it, the caller is any member). Null otherwise.
-- Reveals nothing about anyone's activity to members who can't take over.
create function public.ownership_claim()
returns integer
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_owner public.participants;
  v_treasurer uuid;
  v_days integer;
begin
  if v_me.role = 'owner' then
    return null;
  end if;
  select * into v_owner from public.participants
  where group_id = v_me.group_id and kind = 'member' and role = 'owner' and left_at is null;
  if v_owner.id is null then
    return null;
  end if;
  select treasurer_id into v_treasurer from public.groups where id = v_me.group_id;
  if v_treasurer is not null and v_treasurer <> v_owner.id and v_treasurer <> v_me.id then
    return null;
  end if;
  select current_date - coalesce(ls.seen_on, v_owner.joined_at::date) into v_days
  from (select 1) one
  left join internal.last_seen ls on ls.participant_id = v_owner.id;
  return case when v_days >= 30 then v_days end;
end;
$$;

-- Take over from an absent owner (see ownership_claim). Whoever takes over
-- also runs the pot if the owner did.
create function public.claim_ownership()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_owner uuid;
begin
  if public.ownership_claim() is null then
    raise exception 'Only whoever runs the pot can take over, once the owner has been away for 30 days.'
      using errcode = '42501';
  end if;
  select id into v_owner from public.participants
  where group_id = v_me.group_id and kind = 'member' and role = 'owner' and left_at is null;
  update public.participants set role = 'member' where id = v_owner;
  update public.participants set role = 'owner' where id = v_me.id;
  update public.groups set treasurer_id = v_me.id
  where id = v_me.group_id and (treasurer_id is null or treasurer_id = v_owner);
  perform internal.audit(v_me.group_id, v_me.id, 'group.claim_ownership', v_owner);
end;
$$;

create function public.set_display_name(p_display_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  perform internal.daily_limit(v_me.id, 'member.rename', 3, 'You can change your name three times a day.');
  update public.participants set display_name = internal.clean_name(p_display_name, 40) where id = v_me.id;
  perform internal.audit(v_me.group_id, v_me.id, 'member.rename', v_me.id,
    jsonb_build_object('from', v_me.display_name));
end;
$$;

-- Soft delete: restorable for 30 days by the owner.
create function public.delete_group()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  perform internal.assert_owner(v_me);
  update public.groups set deleted_at = now() where id = v_me.group_id;
  perform internal.audit(v_me.group_id, v_me.id, 'group.delete', v_me.group_id);
end;
$$;

create function public.restore_group()
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_group uuid;
  v_me uuid;
begin
  select p.group_id, p.id into v_group, v_me
  from public.participants p join public.groups g on g.id = p.group_id
  where p.user_id = auth.uid() and p.role = 'owner' and p.left_at is null
    and g.deleted_at > now() - interval '30 days'
    and (internal.requested_group() is null or g.id = internal.requested_group())
  order by g.deleted_at desc
  limit 1;
  if v_group is null then
    raise exception 'There is no deleted group to restore.' using errcode = 'P0002';
  end if;
  update public.groups set deleted_at = null where id = v_group;
  perform internal.audit(v_group, v_me, 'group.restore', v_group);
  return v_group;
end;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 6. Pot and payment functions
-- ───────────────────────────────────────────────────────────────────────────

-- The owner or the current treasurer hands the pot over to another member.
create function public.set_treasurer(p_participant uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_treasurer uuid;
begin
  select treasurer_id into v_treasurer from public.groups where id = v_me.group_id;
  if not (select has_pot from public.groups where id = v_me.group_id) then
    raise exception 'This group has no pot.' using errcode = '22023';
  end if;
  if v_me.role <> 'owner' and v_me.id is distinct from v_treasurer then
    raise exception 'Only the owner or the treasurer can hand over the pot.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.participants
    where id = p_participant and group_id = v_me.group_id and kind = 'member' and left_at is null
  ) then
    raise exception 'Member not found.' using errcode = 'P0002';
  end if;
  -- The old treasurer's PayPal and instructions go with them, so nobody pays the wrong person.
  update public.groups
  set treasurer_id = p_participant, pot_method = 'paypal', paypal_handle = null, pot_instructions = null
  where id = v_me.group_id and treasurer_id is distinct from p_participant;
  perform internal.audit(v_me.group_id, v_me.id, 'pot.set_treasurer', p_participant);
end;
$$;

create function public.update_pot_settings(p_method text, p_paypal_handle text, p_instructions text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  perform internal.daily_limit(v_me.id, 'pot.update_settings', 10, 'How people pay you can change ten times a day.');
  perform internal.assert_treasurer(v_me);
  if p_method = 'paypal' and nullif(btrim(p_paypal_handle), '') is null then
    raise exception 'Enter your PayPal.me username.' using errcode = '22023';
  end if;
  update public.groups
  set pot_method = p_method,
      paypal_handle = nullif(btrim(p_paypal_handle), ''),
      pot_instructions = nullif(btrim(p_instructions), '')
  where id = v_me.group_id;
  perform internal.audit(v_me.group_id, v_me.id, 'pot.update_settings', v_me.group_id,
    jsonb_build_object('method', p_method));
end;
$$;

-- A member says they paid money into the pot. Pending until the treasurer confirms.
create function public.request_top_up(p_amount_cents integer, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_method text;
  v_entry uuid;
begin
  perform internal.daily_limit(v_me.id, 'pot.top_up_request', 10, 'Ten top-ups a day at most: try again tomorrow.');
  if not (select has_pot from public.groups where id = v_me.group_id) then
    raise exception 'This group has no pot: pay people back directly.' using errcode = '22023';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 100000 then
    raise exception 'Top-ups must be between 0.01 and 1000.' using errcode = '22023';
  end if;
  if (select count(*) from public.entries
      where paid_by = v_me.id and kind = 'top_up' and status = 'pending') >= 3 then
    raise exception 'You have three top-ups waiting: wait for the treasurer, or cancel one.' using errcode = '22023';
  end if;
  select case when pot_method = 'paypal' and paypal_handle is not null then 'paypal' else 'other' end
  into v_method from public.groups where id = v_me.group_id;
  insert into public.entries (group_id, kind, paid_by, amount_cents, method, note, status, created_by)
  values (v_me.group_id, 'top_up', v_me.id, p_amount_cents, v_method, nullif(btrim(p_note), ''), 'pending', v_me.id)
  returning id into v_entry;
  insert into public.entry_shares (entry_id, participant_id, shares)
  values (v_entry, internal.pot_of(v_me.group_id), 1);
  perform internal.audit(v_me.group_id, v_me.id, 'pot.top_up_request', v_entry, jsonb_build_object('cents', p_amount_cents));
  return v_entry;
end;
$$;

-- The member can withdraw their own top-up while it is still pending.
create function public.cancel_top_up(p_entry uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  update public.entries set status = 'rejected', decided_by = v_me.id, decided_at = now()
  where id = p_entry and paid_by = v_me.id and kind = 'top_up' and status = 'pending';
  if not found then
    raise exception 'No pending top-up to cancel.' using errcode = 'P0002';
  end if;
  perform internal.audit(v_me.group_id, v_me.id, 'pot.top_up_cancel', p_entry);
end;
$$;

-- The keeper confirms a top-up once the money is there, with the amount that
-- actually arrived when it differs (p_received_cents), or turns it down.
create function public.decide_top_up(p_entry uuid, p_confirm boolean, p_received_cents integer default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  perform internal.assert_treasurer(v_me);
  if p_confirm and p_received_cents is not null and (p_received_cents <= 0 or p_received_cents > 100000) then
    raise exception 'Amounts must be between 0.01 and 1000.' using errcode = '22023';
  end if;
  update public.entries
  set status = case when p_confirm then 'confirmed' else 'rejected' end,
      amount_cents = case when p_confirm then coalesce(p_received_cents, amount_cents) else amount_cents end,
      decided_by = v_me.id, decided_at = now()
  where id = p_entry and group_id = v_me.group_id and kind = 'top_up' and status = 'pending';
  if not found then
    raise exception 'No pending top-up found.' using errcode = 'P0002';
  end if;
  perform internal.audit(v_me.group_id, v_me.id,
    case when p_confirm then 'pot.top_up_confirm' else 'pot.top_up_reject' end, p_entry);
end;
$$;

-- The keeper pays a member back from the pot (leftover credit, a bag the member
-- bought themselves, or emptying the pot to retire it). Like a payment, it
-- waits until the member confirms it, with the amount that arrived; one who
-- has left can't, so theirs counts at once. Never more than the pot holds,
-- less what is already on its way: a keeper who fronts money tops the pot up
-- first, so the ledger says who did.
create function public.pay_back_member(p_participant uuid, p_amount_cents integer, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_member public.participants;
  v_entry uuid;
  v_now boolean;
  v_waiting bigint;
begin
  perform internal.daily_limit(v_me.id, 'pot.pay_back', 20, 'Twenty pay-backs a day at most: try again tomorrow.');
  perform internal.assert_treasurer(v_me);
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 100000 then
    raise exception 'Amounts must be between 0.01 and 1000.' using errcode = '22023';
  end if;
  select * into v_member from public.participants
  where id = p_participant and group_id = v_me.group_id and kind = 'member';
  if v_member.id is null then
    raise exception 'Member not found.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.entries e join public.entry_shares s on s.entry_id = e.id
             where e.group_id = v_me.group_id and e.kind = 'refund' and e.status = 'pending'
               and s.participant_id = p_participant) then
    raise exception 'A pay-back to them is already waiting: wait for them, or cancel it.' using errcode = '22023';
  end if;
  select coalesce(sum(amount_cents), 0) into v_waiting from public.entries
  where group_id = v_me.group_id and kind = 'refund' and status = 'pending';
  if p_amount_cents > internal.pot_cash(v_me.group_id) - v_waiting then
    raise exception 'The pot doesn''t hold that much: to pay more, top it up yourself first.' using errcode = '22023';
  end if;
  v_now := v_member.left_at is not null;
  insert into public.entries (group_id, kind, paid_by, amount_cents, note, status, created_by, decided_by, decided_at)
  values (v_me.group_id, 'refund', internal.pot_of(v_me.group_id), p_amount_cents, nullif(btrim(p_note), ''),
          case when v_now then 'confirmed' else 'pending' end, v_me.id,
          case when v_now then v_me.id end, case when v_now then now() end)
  returning id into v_entry;
  insert into public.entry_shares (entry_id, participant_id, shares) values (v_entry, p_participant, 1);
  perform internal.audit(v_me.group_id, v_me.id, 'pot.pay_back', v_entry,
    jsonb_build_object('cents', p_amount_cents, 'participant', p_participant));
  return v_entry;
end;
$$;

-- The keeper withdraws a pay-back while it is still waiting.
create function public.cancel_pay_back(p_entry uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  perform internal.assert_treasurer(v_me);
  update public.entries set status = 'rejected', decided_by = v_me.id, decided_at = now()
  where id = p_entry and group_id = v_me.group_id and kind = 'refund' and status = 'pending';
  if not found then
    raise exception 'No waiting pay-back to cancel.' using errcode = 'P0002';
  end if;
  perform internal.audit(v_me.group_id, v_me.id, 'pot.pay_back_cancel', p_entry);
end;
$$;

-- Undo a confirmed top-up, pay-back or payment recorded by mistake: top-ups
-- and pay-backs by the pot's keeper; a payment by whoever received it, or the
-- group's owner. It stays in the activity as reversed.
create function public.reverse_entry(p_entry uuid, p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_entry public.entries;
begin
  perform internal.daily_limit(v_me.id, 'entry.reverse', 10, 'Ten reversals a day at most: try again tomorrow.');
  select * into v_entry from public.entries
  where id = p_entry and group_id = v_me.group_id and kind in ('top_up', 'refund', 'payment')
    and status = 'confirmed' and reversed_at is null;
  if v_entry.id is null then
    raise exception 'Nothing to reverse.' using errcode = 'P0002';
  end if;
  if v_entry.kind = 'payment' then
    if v_me.role <> 'owner' and not exists (
      select 1 from public.entry_shares where entry_id = p_entry and participant_id = v_me.id
    ) then
      raise exception 'Only whoever received it, or the owner, can reverse a payment.' using errcode = '42501';
    end if;
  else
    perform internal.assert_treasurer(v_me);
  end if;
  update public.entries
  set reversed_at = now(), reversed_by = v_me.id, reversal_note = nullif(btrim(p_note), '')
  where id = p_entry;
  perform internal.audit(v_me.group_id, v_me.id, 'entry.reverse', p_entry);
end;
$$;

-- ── Starting and retiring a pot ──

-- Any member of a group without a pot starts one, and keeps it: they set up
-- how people pay them, and can hand it over later. Balances carry over.
create function public.start_pot()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  perform internal.daily_limit(v_me.id, 'pot.start', 3, 'A pot can start three times a day.');
  update public.groups
  set has_pot = true, treasurer_id = v_me.id, pot_method = 'paypal', paypal_handle = null, pot_instructions = null
  where id = v_me.group_id and not has_pot;
  if not found then
    raise exception 'This group already has a pot.' using errcode = '22023';
  end if;
  perform internal.audit(v_me.group_id, v_me.id, 'pot.start', v_me.group_id);
end;
$$;

-- The keeper retires the pot once it is empty: no cash left (spent, or paid
-- back), no top-up waiting, no open bag bought from it. Its own balance is then
-- zero, and members go back to paying each other directly.
create function public.retire_pot()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_pot uuid := internal.pot_of(v_me.group_id);
begin
  perform internal.daily_limit(v_me.id, 'pot.retire', 3, 'A pot can retire three times a day.');
  perform internal.assert_treasurer(v_me);
  if exists (select 1 from public.entries
             where group_id = v_me.group_id and kind = 'refund' and status = 'pending') then
    raise exception 'Pay-backs are waiting: wait for them to be confirmed, or cancel them.' using errcode = '22023';
  end if;
  if internal.pot_cash(v_me.group_id) <> 0 then
    raise exception 'The pot still holds money: spend it on a bag, or pay it back first.' using errcode = '22023';
  end if;
  if exists (select 1 from public.entries
             where group_id = v_me.group_id and kind = 'top_up' and status = 'pending') then
    raise exception 'Confirm or turn down the top-ups waiting first.' using errcode = '22023';
  end if;
  if exists (select 1 from public.supplies s join public.entries e on e.id = s.entry_id
             where s.group_id = v_me.group_id and e.paid_by = v_pot
               and s.finished_at is null and s.voided_at is null) then
    raise exception 'Finish the bags bought from the pot first.' using errcode = '22023';
  end if;
  update public.groups
  set has_pot = false, treasurer_id = null, pot_method = 'paypal', paypal_handle = null, pot_instructions = null
  where id = v_me.group_id;
  perform internal.audit(v_me.group_id, v_me.id, 'pot.retire', v_me.group_id);
end;
$$;

-- ── Paying each other back (groups without a pot) ──

-- The caller's own PayPal.me username (or none), so others can pay them directly.
create function public.set_my_paypal(p_handle text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_handle text := nullif(btrim(coalesce(p_handle, '')), '');
begin
  if v_handle !~ '^[A-Za-z0-9._-]{1,40}$' then
    raise exception 'A PayPal.me username: letters, numbers, dots and dashes, up to 40.' using errcode = '22023';
  end if;
  update public.participants set paypal_handle = v_handle where id = v_me.id;
end;
$$;

-- The caller says they paid another member back. Pending until that member
-- confirms it, with the amount that arrived.
create function public.record_payment(p_to uuid, p_amount_cents integer, p_note text default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_entry uuid;
begin
  perform internal.daily_limit(v_me.id, 'payment.record', 10, 'Ten payments a day at most: try again tomorrow.');
  if (select has_pot from public.groups where id = v_me.group_id) then
    raise exception 'This group keeps a pot: top it up instead.' using errcode = '22023';
  end if;
  if p_to is null or p_to = v_me.id or not exists (
    select 1 from public.participants
    where id = p_to and group_id = v_me.group_id and kind = 'member' and left_at is null
  ) then
    raise exception 'Member not found.' using errcode = 'P0002';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 100000 then
    raise exception 'Amounts must be between 0.01 and 1000.' using errcode = '22023';
  end if;
  if (select count(*) from public.entries
      where paid_by = v_me.id and kind = 'payment' and status = 'pending') >= 3 then
    raise exception 'You have three payments waiting: wait for them, or cancel one.' using errcode = '22023';
  end if;
  insert into public.entries (group_id, kind, paid_by, amount_cents, note, status, created_by)
  values (v_me.group_id, 'payment', v_me.id, p_amount_cents, nullif(btrim(p_note), ''), 'pending', v_me.id)
  returning id into v_entry;
  insert into public.entry_shares (entry_id, participant_id, shares) values (v_entry, p_to, 1);
  perform internal.audit(v_me.group_id, v_me.id, 'payment.record', v_entry,
    jsonb_build_object('cents', p_amount_cents, 'to', p_to));
  return v_entry;
end;
$$;

-- The payer withdraws their payment while it is still waiting.
create function public.cancel_payment(p_entry uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  update public.entries set status = 'rejected', decided_by = v_me.id, decided_at = now()
  where id = p_entry and paid_by = v_me.id and kind = 'payment' and status = 'pending';
  if not found then
    raise exception 'No waiting payment to cancel.' using errcode = 'P0002';
  end if;
  perform internal.audit(v_me.group_id, v_me.id, 'payment.cancel', p_entry);
end;
$$;

-- Whoever a payment (or a pay-back from the pot) is for confirms it with the
-- amount that arrived (only that is settled, whatever the balances do
-- meanwhile), or, without an amount, says it never came.
create function public.decide_payment(p_entry uuid, p_received_cents integer default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_kind text;
begin
  if p_received_cents is not null and (p_received_cents <= 0 or p_received_cents > 100000) then
    raise exception 'Amounts must be between 0.01 and 1000.' using errcode = '22023';
  end if;
  if p_received_cents > (select amount_cents from public.entries
                         where id = p_entry and kind = 'refund' and status = 'pending') then
    raise exception 'A pay-back counts at most what was sent from the pot.' using errcode = '22023';
  end if;
  update public.entries e
  set status = case when p_received_cents is null then 'rejected' else 'confirmed' end,
      amount_cents = coalesce(p_received_cents, e.amount_cents),
      decided_by = v_me.id, decided_at = now()
  where e.id = p_entry and e.group_id = v_me.group_id and e.kind in ('payment', 'refund')
    and e.status = 'pending'
    and exists (select 1 from public.entry_shares s where s.entry_id = e.id and s.participant_id = v_me.id)
  returning e.kind into v_kind;
  if v_kind is null then
    raise exception 'No waiting payment to you found.' using errcode = 'P0002';
  end if;
  perform internal.audit(v_me.group_id, v_me.id,
    case when v_kind = 'refund' then 'pot.pay_back_' else 'payment.' end
      || case when p_received_cents is null then 'reject' else 'confirm' end, p_entry,
    jsonb_build_object('cents', p_received_cents));
end;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 7. Supply functions (beans and milk)
-- ───────────────────────────────────────────────────────────────────────────

-- A tasting note as kept: trimmed, single-spaced, lower case; letters, spaces,
-- hyphens and apostrophes, up to 20.
create function internal.tidy_note(p_note text)
returns text
language plpgsql immutable set search_path = ''
as $$
declare
  v text := lower(regexp_replace(btrim(coalesce(p_note, '')), '\s+', ' ', 'g'));
begin
  if v !~ '^[[:alpha:]][[:alpha:] ''-]{0,19}$' then
    raise exception 'A note is a word or two: letters only, up to 20.' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- Who may remove a bag's tasting notes: the group's owner, and whoever added the bag.
create function internal.can_edit_notes(p_bag uuid, p_me public.participants)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.supplies s join public.entries e on e.id = s.entry_id
    where s.id = p_bag and s.group_id = p_me.group_id
      and (p_me.role = 'owner' or e.created_by = p_me.id))
$$;

-- A bag of beans or some milk, paid from the pot (treasurer only) or by the
-- member who bought it. size: grams (beans) or millilitres (milk). p_notes:
-- the tasting notes printed on a bag of beans, five at most.
create function public.add_supply(
  p_kind text, p_name text, p_size integer, p_price_cents integer,
  p_paid_from_pot boolean default true, p_roaster text default null, p_origin text default null,
  p_notes text[] default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_payer uuid;
  v_entry uuid;
  v_supply uuid;
begin
  if (select count(*) from public.supplies
      where group_id = v_me.group_id and finished_at is null and voided_at is null) >= 10 then
    raise exception 'Ten are open on the shelf already: finish one first.' using errcode = '54000';
  end if;
  perform internal.daily_limit(v_me.id, 'supply.add', 10, 'Ten bags or milks a day at most: try again tomorrow.');
  if p_kind is null or p_kind not in ('beans', 'milk') then
    raise exception 'Pick beans or milk.' using errcode = '22023';
  end if;
  if p_paid_from_pot then
    perform internal.assert_treasurer(v_me);
    v_payer := internal.pot_of(v_me.group_id);
  else
    v_payer := v_me.id;
  end if;
  if p_price_cents is null or p_price_cents <= 0 or p_price_cents > 100000 then
    raise exception 'Enter the price.' using errcode = '22023';
  end if;
  insert into public.entries (group_id, kind, paid_by, amount_cents, created_by)
  values (v_me.group_id, 'supply', v_payer, p_price_cents, v_me.id)
  returning id into v_entry;
  insert into public.supplies (group_id, kind, entry_id, name, roaster, origin, size, price_cents)
  values (v_me.group_id, p_kind, v_entry, internal.clean_name(p_name, 40),
          case when p_kind = 'beans' then nullif(btrim(p_roaster), '') end,
          case when p_kind = 'beans' then nullif(btrim(p_origin), '') end,
          p_size, p_price_cents)
  returning id into v_supply;
  if p_kind = 'beans' and cardinality(p_notes) > 0 then
    if cardinality(p_notes) > 5 then
      raise exception 'Five tasting notes at most.' using errcode = '22023';
    end if;
    insert into public.bag_notes (supply_id, note, on_bag, added_by)
    select distinct v_supply, internal.tidy_note(n), true, v_me.id from unnest(p_notes) n;
  end if;
  perform internal.audit(v_me.group_id, v_me.id, 'supply.add', v_supply,
    jsonb_build_object('kind', p_kind, 'cents', p_price_cents, 'from_pot', p_paid_from_pot));
  return v_supply;
end;
$$;

-- Split the cost by units actually logged. Leavers keep their frozen estimate.
create function public.finish_supply(p_supply uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_supply public.supplies;
begin
  select * into v_supply from public.supplies
  where id = p_supply and group_id = v_me.group_id and voided_at is null and finished_at is null
  for update;
  if v_supply.id is null then
    raise exception 'This is not open.' using errcode = 'P0002';
  end if;

  insert into public.entry_shares (entry_id, participant_id, shares)
  select v_supply.entry_id, l.participant_id, sum(l.units)
  from public.logs l
  where l.supply_id = v_supply.id and l.voided_at is null
    and not exists (select 1 from public.entry_shares s
                    where s.entry_id = v_supply.entry_id and s.participant_id = l.participant_id)
  group by l.participant_id;

  -- Nobody (else) used it: whoever paid absorbs the rest.
  if not exists (select 1 from public.entry_shares where entry_id = v_supply.entry_id and shares is not null) then
    insert into public.entry_shares (entry_id, participant_id, shares)
    select v_supply.entry_id, e.paid_by, 1 from public.entries e where e.id = v_supply.entry_id
    on conflict do nothing;
  end if;

  update public.supplies set finished_at = now(), finished_by = v_me.id where id = v_supply.id;
  perform internal.audit(v_me.group_id, v_me.id, 'supply.finish', v_supply.id);
end;
$$;

-- A bag emptied into the grinder's tank (p_in), or taken back out of it (marked
-- by mistake). Only a label: the bag stays open, so logging and its split are
-- unchanged until someone finishes it, when the grinder runs dry.
create function public.set_in_grinder(p_bag uuid, p_in boolean default true)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  update public.supplies set in_grinder_at = case when p_in then coalesce(in_grinder_at, now()) end
  where id = p_bag and group_id = v_me.group_id and kind = 'beans'
    and voided_at is null and finished_at is null;
  if not found then
    raise exception 'This bag is not open.' using errcode = 'P0002';
  end if;
  perform internal.audit(v_me.group_id, v_me.id,
    case when p_in then 'supply.to_grinder' else 'supply.from_grinder' end, p_bag);
end;
$$;

-- Who can reopen a finished supply: the treasurer, or whoever finished it, within
-- a day (a mistake is noticed quickly; later, people may have paid on its split).
create function internal.can_reopen(p_supply public.supplies, p_me public.participants)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select p_supply.finished_at is not null and (
    (p_supply.finished_by = p_me.id and p_supply.finished_at > now() - interval '1 day')
    or exists (select 1 from public.groups g
               where g.id = p_me.group_id
                 and (g.treasurer_id = p_me.id or (g.treasurer_id is null and p_me.role = 'owner'))))
$$;

-- Undo "finished" (e.g. marked by mistake): balances go back to the estimate
-- until it is finished again. Leavers' frozen shares stay.
create function public.reopen_supply(p_supply uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_supply public.supplies;
begin
  select * into v_supply from public.supplies
  where id = p_supply and group_id = v_me.group_id and voided_at is null and finished_at is not null
  for update;
  if v_supply.id is null then
    raise exception 'This is not finished.' using errcode = 'P0002';
  end if;
  if not internal.can_reopen(v_supply, v_me) then
    raise exception 'Only the treasurer, or whoever finished it within a day, can reopen it.'
      using errcode = '42501';
  end if;
  delete from public.entry_shares where entry_id = v_supply.entry_id and shares is not null;
  update public.supplies set finished_at = null, finished_by = null where id = v_supply.id;
  perform internal.audit(v_me.group_id, v_me.id, 'supply.reopen', v_supply.id);
end;
$$;

-- Remove a supply added by mistake. Only possible before anyone logged from it.
create function public.void_supply(p_supply uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_supply public.supplies;
begin
  select * into v_supply from public.supplies
  where id = p_supply and group_id = v_me.group_id and voided_at is null for update;
  if v_supply.id is null then
    raise exception 'Not found.' using errcode = 'P0002';
  end if;
  if not exists (select 1 from public.entries e where e.id = v_supply.entry_id and e.paid_by = v_me.id) then
    perform internal.assert_treasurer(v_me);
  end if;
  if exists (select 1 from public.logs where supply_id = v_supply.id and voided_at is null) then
    raise exception 'Someone already used it; finish it instead.' using errcode = '42501';
  end if;
  update public.supplies set voided_at = now(), voided_by = v_me.id where id = v_supply.id;
  update public.entries set reversed_at = now(), reversed_by = v_me.id, reversal_note = 'Removed'
  where id = v_supply.entry_id;
  perform internal.audit(v_me.group_id, v_me.id, 'supply.void', v_supply.id);
end;
$$;

-- Rate a bag of beans, 1 to 5; without a rating, take yours back.
create function public.rate_bean_bag(p_bag uuid, p_rating integer default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  if not exists (select 1 from public.supplies
                 where id = p_bag and group_id = v_me.group_id and kind = 'beans' and voided_at is null) then
    raise exception 'Bag not found.' using errcode = 'P0002';
  end if;
  if p_rating is null then
    delete from public.bean_votes where supply_id = p_bag and participant_id = v_me.id;
    return;
  end if;
  insert into public.bean_votes (supply_id, participant_id, rating)
  values (p_bag, v_me.id, p_rating)
  on conflict (supply_id, participant_id) do update set rating = excluded.rating, updated_at = now();
end;
$$;

-- Pick or unpick a tasting note on a bag of beans (picking is agreeing with it):
-- one of the bag's notes, or a new word while the bag has fewer than five. A
-- member's word nobody picks any more is removed; those printed on the bag stay.
-- Returns whether the caller now picks it.
create function public.toggle_bean_note(p_bag uuid, p_note text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_note text := internal.tidy_note(p_note);
begin
  -- Locked, so two new notes at once can't make six.
  perform 1 from public.supplies
  where id = p_bag and group_id = v_me.group_id and kind = 'beans' and voided_at is null
  for update;
  if not found then
    raise exception 'Bag not found.' using errcode = 'P0002';
  end if;
  delete from public.bean_notes where supply_id = p_bag and participant_id = v_me.id and note = v_note;
  if found then
    delete from public.bag_notes b
    where b.supply_id = p_bag and b.note = v_note and not b.on_bag
      and not exists (select 1 from public.bean_notes bn where bn.supply_id = p_bag and bn.note = v_note);
    return false;
  end if;
  if not exists (select 1 from public.bag_notes where supply_id = p_bag and note = v_note) then
    if (select count(*) from public.bag_notes where supply_id = p_bag) >= 5 then
      raise exception 'This bag has its five notes: pick one you taste.' using errcode = '22023';
    end if;
    insert into public.bag_notes (supply_id, note, added_by) values (p_bag, v_note, v_me.id);
  end if;
  insert into public.bean_notes (supply_id, participant_id, note) values (p_bag, v_me.id, v_note);
  return true;
end;
$$;

-- Remove a tasting note from a bag, with everyone's picks of it: the group's
-- owner or whoever added the bag (internal.can_edit_notes).
create function public.remove_bean_note(p_bag uuid, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_note text := lower(regexp_replace(btrim(coalesce(p_note, '')), '\s+', ' ', 'g'));
begin
  if not internal.can_edit_notes(p_bag, v_me) then
    raise exception 'Only the owner, or whoever added the bag, can remove its notes.' using errcode = '42501';
  end if;
  delete from public.bag_notes where supply_id = p_bag and note = v_note;
  if not found then
    raise exception 'Note not found.' using errcode = 'P0002';
  end if;
  perform internal.audit(v_me.group_id, v_me.id, 'note.remove', p_bag, jsonb_build_object('note', v_note));
end;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 8. Logging (coffee and milk)
-- ───────────────────────────────────────────────────────────────────────────

-- The open supply of a kind to log from: the one asked for, else the only one
-- open. Null when none is open. Several open and none asked for: the caller
-- must choose (the app asks).
create function internal.pick_supply(p_group uuid, p_kind text, p_supply uuid)
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  -- Locked (shared) until the log is written, so finishing the supply at the same
  -- moment waits for the log and counts it in the split.
  select coalesce(array_agg(o.id order by o.opened_at desc), '{}') into v_ids
  from (select s.id, s.opened_at
        from public.supplies s
        where s.group_id = p_group and s.kind = p_kind and s.finished_at is null and s.voided_at is null
          and (p_supply is null or s.id = p_supply)
        for share) o;
  if cardinality(v_ids) = 1 then
    return v_ids[1];
  end if;
  if p_supply is not null then
    raise exception 'That one is no longer open.' using errcode = 'P0002';
  end if;
  if cardinality(v_ids) > 1 then
    raise exception 'Several are open: pick one.' using errcode = '22023';
  end if;
  return null;
end;
$$;

-- Log a coffee from a bag of beans (the given one, or the only one open).
create function public.log_coffee(p_units integer, p_bag uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_bag uuid;
  v_log uuid;
begin
  if (select count(*) from public.logs where participant_id = v_me.id and kind = 'coffee'
      and voided_at is null and logged_at > now() - interval '1 day') >= 15 then
    raise exception 'That''s 15 coffees today: is the button stuck?' using errcode = '54000';
  end if;
  if (select count(*) from public.logs where participant_id = v_me.id
      and logged_at > now() - interval '1 day') >= 50 then
    raise exception 'That''s a lot of taps today: try again tomorrow.' using errcode = '54000';
  end if;
  if p_units is null or p_units not in (1, 2) then
    raise exception 'A shot is single (1) or double (2).' using errcode = '22023';
  end if;
  v_bag := internal.pick_supply(v_me.group_id, 'beans', p_bag);
  if v_bag is null then
    raise exception 'There is no open bag to log from.' using errcode = 'P0002';
  end if;
  insert into public.logs (group_id, participant_id, kind, supply_id, units)
  values (v_me.group_id, v_me.id, 'coffee', v_bag, p_units)
  returning id into v_log;
  return v_log;
end;
$$;

-- Log a portion of milk, from the given milk or the only one open.
create function public.log_milk(p_supply uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_milk uuid := internal.pick_supply(v_me.group_id, 'milk', p_supply);
  v_log uuid;
begin
  if (select count(*) from public.logs where participant_id = v_me.id and kind = 'milk'
      and voided_at is null and logged_at > now() - interval '1 day') >= 15 then
    raise exception 'That''s 15 milks today: is the button stuck?' using errcode = '54000';
  end if;
  if (select count(*) from public.logs where participant_id = v_me.id
      and logged_at > now() - interval '1 day') >= 50 then
    raise exception 'That''s a lot of taps today: try again tomorrow.' using errcode = '54000';
  end if;
  if v_milk is null then
    raise exception 'There is no open milk to log from.' using errcode = 'P0002';
  end if;
  insert into public.logs (group_id, participant_id, kind, supply_id, units)
  values (v_me.group_id, v_me.id, 'milk', v_milk, 1)
  returning id into v_log;
  return v_log;
end;
$$;

-- Undo the caller's latest log (coffee or milk), if it was today (group time
-- zone) and its supply is still open.
create function public.undo_last_log()
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_tz text;
  v_log uuid;
begin
  select timezone into v_tz from public.groups where id = v_me.group_id;
  select l.id into v_log
  from public.logs l
  join public.supplies s on s.id = l.supply_id
  where l.participant_id = v_me.id and l.voided_at is null and s.finished_at is null
    and (l.logged_at at time zone v_tz)::date = (now() at time zone v_tz)::date
  order by l.logged_at desc limit 1
  -- Like logging: a finish at the same moment waits, then this sees it finished.
  for update of l for share of s;
  if v_log is null then
    raise exception 'Nothing from today to undo.' using errcode = 'P0002';
  end if;
  update public.logs set voided_at = now() where id = v_log;
  perform internal.audit(v_me.group_id, v_me.id, 'log.undo', v_log);
  return v_log;
end;
$$;

-- ───────────────────────────────────────────────────────────────────────────
-- 9. Read functions
-- ───────────────────────────────────────────────────────────────────────────

-- Every participant of the caller's group with their money position.
--   balance_cents   confirmed ledger balance (paid − consumed)
--   estimate_cents  running estimate of shots on open bags
--   credit_cents    balance − estimate: what the Cup screen shows
--   settled_cents   balance on finished supplies only (internal.settled_balances): what settling up goes by
create function public.get_balances()
returns table (
  participant_id uuid, kind text, display_name text, active boolean,
  paid_cents bigint, consumed_cents bigint, balance_cents bigint,
  open_units bigint, estimate_cents bigint, credit_cents bigint, settled_cents bigint
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_group uuid := public.my_group_id();
begin
  if v_group is null then
    raise exception 'You are not in a group.' using errcode = 'P0002';
  end if;
  return query
  select p.id, p.kind, p.display_name, p.left_at is null,
         b.paid_cents, b.consumed_cents, b.balance_cents,
         coalesce(o.units, 0), coalesce(o.cents, 0), b.balance_cents - coalesce(o.cents, 0), sb.cents
  from public.participants p
  join internal.balances(v_group) b on b.participant_id = p.id
  join internal.settled_balances(v_group) sb on sb.participant_id = p.id
  left join internal.open_estimates(v_group) o on o.participant_id = p.id
  where p.group_id = v_group
  order by p.kind desc, p.display_name;
end;
$$;

-- Every (non-removed) supply of the caller's group with its use so far.
--   expected_units  units it should give (shots for beans, portions for milk)
--   units_logged    units logged from it (a double counts 2)
--   my_units        the caller's share of those
--   my_logs         the caller's taps on it (a double is one coffee)
--   unit_cents      final cost per unit once finished, estimate while open
--   in_grinder_at   when the bag was emptied into the grinder (still open), else null
--   can_reopen      finished, and the caller may reopen it (internal.can_reopen)
--   notes           tasting notes, most picked first: [{note, count, mine, on_bag}]
--   can_edit_notes  the caller may remove its notes (internal.can_edit_notes)
create function public.get_supplies()
returns table (
  id uuid, kind text, name text, roaster text, origin text, size integer, price_cents integer,
  opened_at timestamptz, in_grinder_at timestamptz, finished_at timestamptz, from_pot boolean, paid_by_name text,
  paid_by_me boolean, expected_units integer, units_logged bigint, my_units bigint, my_logs bigint,
  unit_cents numeric, avg_rating numeric, rating_count bigint, my_rating smallint,
  can_reopen boolean, notes jsonb, can_edit_notes boolean
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
begin
  return query
  select s.id, s.kind, s.name, s.roaster, s.origin, s.size, s.price_cents,
         s.opened_at, s.in_grinder_at, s.finished_at, payer.kind = 'pot', payer.display_name,
         payer.id = v_me.id,
         internal.expected_units(s, g),
         coalesce(l.units, 0), coalesce(l.mine, 0), coalesce(l.my_logs, 0),
         round(case when s.finished_at is not null and coalesce(l.units, 0) > 0
                    then s.price_cents::numeric / l.units
                    else internal.estimated_unit_cents(s, g) end, 2),
         round(v.avg, 1), coalesce(v.n, 0), mv.rating,
         internal.can_reopen(s, v_me),
         coalesce((
           select jsonb_agg(jsonb_build_object('note', bn.note, 'count', p.n, 'mine', p.mine, 'on_bag', bn.on_bag)
                            order by p.n desc, bn.on_bag desc, bn.note)
           from public.bag_notes bn
           cross join lateral (
             select count(*) as n, coalesce(bool_or(x.participant_id = v_me.id), false) as mine
             from public.bean_notes x where x.supply_id = bn.supply_id and x.note = bn.note
           ) p
           where bn.supply_id = s.id
         ), '[]'::jsonb),
         internal.can_edit_notes(s.id, v_me)
  from public.supplies s
  join public.groups g on g.id = s.group_id
  join public.entries e on e.id = s.entry_id
  join public.participants payer on payer.id = e.paid_by
  left join lateral (
    select sum(cl.units) as units,
           sum(cl.units) filter (where cl.participant_id = v_me.id) as mine,
           count(*) filter (where cl.participant_id = v_me.id) as my_logs
    from public.logs cl where cl.supply_id = s.id and cl.voided_at is null
  ) l on true
  left join lateral (
    select avg(bv.rating) as avg, count(*) as n from public.bean_votes bv where bv.supply_id = s.id
  ) v on true
  left join public.bean_votes mv on mv.supply_id = s.id and mv.participant_id = v_me.id
  where s.group_id = v_me.group_id and s.voided_at is null
  order by s.finished_at is not null, s.kind, coalesce(s.finished_at, s.opened_at) desc;
end;
$$;

-- The caller's logs today (group time zone), newest first.
create function public.get_my_day()
returns table (id uuid, kind text, units smallint, logged_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_tz text;
begin
  select timezone into v_tz from public.groups where groups.id = v_me.group_id;
  return query
  select l.id, l.kind, l.units, l.logged_at
  from public.logs l
  where l.participant_id = v_me.id and l.voided_at is null
    and (l.logged_at at time zone v_tz)::date = (now() at time zone v_tz)::date
  order by l.logged_at desc;
end;
$$;

-- ── League ──
-- Periods are calendar months in the group's timezone: 'month' (this one),
-- 'last_month', or 'all'.
create function internal.league_bounds(p_group uuid, p_period text, out p_from timestamptz, out p_to timestamptz)
language plpgsql stable set search_path = ''
as $$
declare
  v_tz text;
  v_month timestamp;
begin
  select timezone into v_tz from public.groups where id = p_group;
  v_month := date_trunc('month', now() at time zone v_tz);
  case p_period
    when 'month' then
      p_from := v_month at time zone v_tz;
      p_to := (v_month + interval '1 month') at time zone v_tz;
    when 'last_month' then
      p_from := (v_month - interval '1 month') at time zone v_tz;
      p_to := v_month at time zone v_tz;
    when 'all' then
      p_from := '-infinity';
      p_to := 'infinity';
    else
      raise exception 'Unknown period.' using errcode = '22023';
  end case;
end;
$$;

-- Coffees per member in the period, most first. Everyone active is listed (with
-- 0 if need be); people who left only if they had coffees in it.
create function public.get_league(p_period text default 'month')
returns table (
  participant_id uuid, display_name text, active boolean, is_me boolean,
  coffees bigint, shots bigint, milk bigint
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_from timestamptz;
  v_to timestamptz;
begin
  select b.p_from, b.p_to into v_from, v_to from internal.league_bounds(v_me.group_id, p_period) b;
  return query
  select p.id, p.display_name, p.left_at is null, p.id = v_me.id,
         count(l.id) filter (where l.kind = 'coffee'),
         coalesce(sum(l.units) filter (where l.kind = 'coffee'), 0)::bigint,
         count(l.id) filter (where l.kind = 'milk')
  from public.participants p
  left join public.logs l
    on l.participant_id = p.id and l.voided_at is null
   and l.logged_at >= v_from and l.logged_at < v_to
  where p.group_id = v_me.group_id and p.kind = 'member'
  group by p.id
  having p.left_at is null or count(l.id) filter (where l.kind = 'coffee') > 0
  order by count(l.id) filter (where l.kind = 'coffee') desc,
           coalesce(sum(l.units) filter (where l.kind = 'coffee'), 0) desc, p.display_name;
end;
$$;

-- A period's coffees, with their day and time of day in the group's timezone.
create function internal.award_coffees(p_group uuid, p_from timestamptz, p_to timestamptz)
returns table (participant_id uuid, logged_at timestamptz, units smallint, day date, at_time time)
language sql stable security definer set search_path = ''
as $$
  select l.participant_id, l.logged_at, l.units,
         (l.logged_at at time zone g.timezone)::date, (l.logged_at at time zone g.timezone)::time
  from public.logs l join public.groups g on g.id = l.group_id
  where l.group_id = p_group and l.kind = 'coffee' and l.voided_at is null
    and l.logged_at >= p_from and l.logged_at < p_to
$$;

-- A period's awards, at most one winner each. None at all unless at least two
-- people had a coffee in the period (a league of one is no league).
--   top_shot        most coffees (value: coffees)
--   early_bird      most days with the group's first coffee (value: days)
--   night_owl       the latest coffee of the period; before 5 am counts as the night
--                   before (value: minutes after the day's midnight, up to 29:00)
--   snooze_button   latest first coffee of their day on average, 3+ days (value: minutes after midnight)
--   double_trouble  most doubles (value: doubles)
--   latte_lover     most milks (value: milks)
--   back_to_back    shortest gap between two of their coffees, a minute or more (value: seconds)
--   one_and_done    most days with exactly one coffee (value: days)
--   coffee_deprived fewest coffees, at least one, among people in the group for the
--                   whole period; not for all time (value: coffees)
--   comeback_kid    back after the longest break without coffee, a week or more (value: days)
create function internal.awards(p_group uuid, p_from timestamptz, p_to timestamptz)
returns table (award text, participant_id uuid, value numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select count(distinct c.participant_id) from internal.award_coffees(p_group, p_from, p_to) c) < 2 then
    return;
  end if;

  return query
  select 'top_shot'::text, c.participant_id, count(*)::numeric
  from internal.award_coffees(p_group, p_from, p_to) c join public.participants p on p.id = c.participant_id
  group by c.participant_id, p.display_name
  order by count(*) desc, sum(c.units) desc, p.display_name limit 1;

  return query
  select 'early_bird'::text, f.participant_id, count(*)::numeric
  from (select distinct on (c.day) c.participant_id from internal.award_coffees(p_group, p_from, p_to) c order by c.day, c.logged_at) f
  join public.participants p on p.id = f.participant_id
  group by f.participant_id, p.display_name
  order by count(*) desc, p.display_name limit 1;

  return query
  select 'night_owl'::text, c.participant_id,
         max(extract(epoch from c.at_time) / 60 + case when c.at_time < '05:00' then 1440 else 0 end)::numeric
  from internal.award_coffees(p_group, p_from, p_to) c join public.participants p on p.id = c.participant_id
  group by c.participant_id, p.display_name
  order by 3 desc, p.display_name limit 1;

  return query
  select 'snooze_button'::text, d.participant_id, round(avg(extract(epoch from d.first_at) / 60))
  from (select c.participant_id, c.day, min(c.at_time) as first_at
        from internal.award_coffees(p_group, p_from, p_to) c group by c.participant_id, c.day) d
  join public.participants p on p.id = d.participant_id
  group by d.participant_id, p.display_name
  having count(*) >= 3
  order by avg(extract(epoch from d.first_at)) desc, p.display_name limit 1;

  return query
  select 'double_trouble'::text, c.participant_id, count(*)::numeric
  from internal.award_coffees(p_group, p_from, p_to) c join public.participants p on p.id = c.participant_id
  where c.units = 2
  group by c.participant_id, p.display_name
  order by count(*) desc, p.display_name limit 1;

  return query
  select 'latte_lover'::text, l.participant_id, count(*)::numeric
  from public.logs l join public.participants p on p.id = l.participant_id
  where l.group_id = p_group and l.kind = 'milk' and l.voided_at is null
    and l.logged_at >= p_from and l.logged_at < p_to
  group by l.participant_id, p.display_name
  order by count(*) desc, p.display_name limit 1;

  return query
  select 'back_to_back'::text, g.participant_id, min(g.gap)
  from (select c.participant_id,
               extract(epoch from c.logged_at - lag(c.logged_at) over (partition by c.participant_id order by c.logged_at)) as gap
        from internal.award_coffees(p_group, p_from, p_to) c) g
  join public.participants p on p.id = g.participant_id
  where g.gap >= 60
  group by g.participant_id, p.display_name
  order by min(g.gap), p.display_name limit 1;

  return query
  select 'one_and_done'::text, d.participant_id, count(*)::numeric
  from (select c.participant_id, c.day from internal.award_coffees(p_group, p_from, p_to) c
        group by c.participant_id, c.day having count(*) = 1) d
  join public.participants p on p.id = d.participant_id
  group by d.participant_id, p.display_name
  order by count(*) desc, p.display_name limit 1;

  if p_from > '-infinity' then
    return query
    select 'coffee_deprived'::text, c.participant_id, count(*)::numeric
    from internal.award_coffees(p_group, p_from, p_to) c join public.participants p on p.id = c.participant_id
    where p.joined_at <= p_from and (p.left_at is null or p.left_at >= p_to)
    group by c.participant_id, p.display_name
    order by count(*), sum(c.units), p.display_name limit 1;
  end if;

  return query
  select 'comeback_kid'::text, g.participant_id, floor(max(g.gap) / 86400)
  from (select l.participant_id, l.logged_at,
               extract(epoch from l.logged_at - lag(l.logged_at) over (partition by l.participant_id order by l.logged_at)) as gap
        from public.logs l
        where l.group_id = p_group and l.kind = 'coffee' and l.voided_at is null and l.logged_at < p_to) g
  join public.participants p on p.id = g.participant_id
  where g.logged_at >= p_from and g.gap >= 7 * 86400
  group by g.participant_id, p.display_name
  order by max(g.gap) desc, p.display_name limit 1;
end;
$$;

-- The period's awards (see internal.awards), in the order the League shows them.
create function public.get_league_awards(p_period text default 'month')
returns table (award text, participant_id uuid, display_name text, value numeric)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_from timestamptz;
  v_to timestamptz;
begin
  select b.p_from, b.p_to into v_from, v_to from internal.league_bounds(v_me.group_id, p_period) b;
  return query
  select a.award, a.participant_id, p.display_name, a.value
  from internal.awards(v_me.group_id, v_from, v_to) a
  join public.participants p on p.id = a.participant_id;
end;
$$;

-- The trophy cabinet: every award each person won in the group's finished
-- months (this month counts once it is over), with the months they won it.
create function public.get_trophies()
returns table (
  participant_id uuid, display_name text, active boolean, is_me boolean,
  award text, wins bigint, months date[]
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me public.participants := internal.me();
  v_tz text;
  v_first timestamp;
  v_this timestamp;
begin
  select g.timezone, date_trunc('month', g.created_at at time zone g.timezone)
  into v_tz, v_first from public.groups g where g.id = v_me.group_id;
  v_this := date_trunc('month', now() at time zone v_tz);
  return query
  select p.id, p.display_name, p.left_at is null, p.id = v_me.id,
         a.award, count(*), array_agg(m::date order by m)
  from generate_series(v_first, v_this - interval '1 month', interval '1 month') m
  cross join lateral internal.awards(v_me.group_id, m at time zone v_tz, (m + interval '1 month') at time zone v_tz) a
  join public.participants p on p.id = a.participant_id
  group by p.id, a.award
  order by p.display_name, a.award;
end;
$$;

-- The pot's cash, pending top-ups, and how many bags it can buy.
create function public.get_pot_status()
returns table (cash_cents bigint, pending_cents bigint, pending_count bigint, last_bag_price_cents integer)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_group uuid := public.my_group_id();
begin
  if v_group is null then
    raise exception 'You are not in a group.' using errcode = 'P0002';
  end if;
  return query
  select
    internal.pot_cash(v_group),
    coalesce((select sum(e.amount_cents) from public.entries e
              where e.group_id = v_group and e.kind = 'top_up' and e.status = 'pending'), 0)::bigint,
    (select count(*) from public.entries e
     where e.group_id = v_group and e.kind = 'top_up' and e.status = 'pending'),
    (select s.price_cents from public.supplies s
     where s.group_id = v_group and s.kind = 'beans' and s.voided_at is null order by s.opened_at desc limit 1);
end;
$$;

-- What someone sees before joining: callable by any signed-in user with the code.
create function public.get_invite_preview(p_invite_code text)
returns table (group_name text, member_count bigint, treasurer_name text, current_bag text)
language sql stable security definer set search_path = ''
as $$
  select g.name,
         (select count(*) from public.participants p where p.group_id = g.id and p.kind = 'member' and p.left_at is null),
         (select p.display_name from public.participants p where p.id = g.treasurer_id),
         (select s.name from public.supplies s
          where s.group_id = g.id and s.kind = 'beans' and s.finished_at is null and s.voided_at is null
          order by s.opened_at desc limit 1)
  from public.groups g
  where g.invite_code = btrim(p_invite_code) and g.deleted_at is null and auth.uid() is not null
$$;

-- Lock down function access: nothing for anonymous visitors, RPCs for signed-in users.
revoke all on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- Keep-alive for free-tier projects, which pause after a week without database
-- activity (see .github/workflows/keep-alive.yml). Reveals nothing.
create function public.ping()
returns boolean
language sql stable
as $$ select true $$;
grant execute on function public.ping() to anon, authenticated;

-- ───────────────────────────────────────────────────────────────────────────
-- 10. Scheduled cleanup jobs
-- ───────────────────────────────────────────────────────────────────────────

-- Purge groups deleted more than 30 days ago.
create function internal.purge_deleted_groups()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_groups uuid[];
begin
  select coalesce(array_agg(id), '{}') into v_groups
  from public.groups where deleted_at < now() - interval '30 days';
  -- Children first: they reference participants, which reference the group.
  delete from public.logs where group_id = any (v_groups);
  delete from public.supplies where group_id = any (v_groups);
  delete from public.entries where group_id = any (v_groups);
  delete from public.audit_events where group_id = any (v_groups);
  update public.groups set treasurer_id = null where id = any (v_groups);
  delete from public.participants where group_id = any (v_groups);
  delete from public.groups where id = any (v_groups);
  return cardinality(v_groups);
end;
$$;

-- Delete anonymous accounts that never joined a group within a week.
create function internal.purge_unused_anonymous_users()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from auth.users u
  where u.is_anonymous
    and u.created_at < now() - interval '7 days'
    and not exists (select 1 from public.participants p where p.user_id = u.id);
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on all functions in schema internal from public;

select cron.schedule('split-shot-purge-deleted-groups', '17 3 * * *', 'select internal.purge_deleted_groups()');
select cron.schedule('split-shot-purge-anonymous-users', '27 3 * * *', 'select internal.purge_unused_anonymous_users()');
