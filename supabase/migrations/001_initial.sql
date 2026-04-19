-- Enable extensions
create extension if not exists "uuid-ossp";

-- ── Tables ────────────────────────────────────

create table public.profiles (
  id          uuid references auth.users on delete cascade not null primary key,
  username    text unique,
  full_name   text,
  avatar_url  text,
  updated_at  timestamptz default now()
);

create table public.bean_bags (
  id             uuid default gen_random_uuid() primary key,
  name           text not null,
  roaster        text,
  origin         text,
  weight_grams   integer not null check (weight_grams > 0),
  price_cents    integer not null check (price_cents > 0),
  purchase_date  date default current_date,
  registered_by  uuid references public.profiles(id) on delete set null,
  notes          text,
  is_active      boolean default true,
  created_at     timestamptz default now()
);

create table public.coffee_logs (
  id           uuid default gen_random_uuid() primary key,
  user_id      uuid references public.profiles(id) on delete cascade not null,
  bean_bag_id  uuid references public.bean_bags(id) on delete set null,
  logged_at    timestamptz default now()
);

create table public.bean_votes (
  id            uuid default gen_random_uuid() primary key,
  user_id       uuid references public.profiles(id) on delete cascade not null,
  bean_bag_id   uuid references public.bean_bags(id) on delete cascade not null,
  rating        integer not null check (rating between 1 and 5),
  created_at    timestamptz default now(),
  unique (user_id, bean_bag_id)
);

-- ── Indexes ───────────────────────────────────

create index coffee_logs_user_id_idx    on public.coffee_logs (user_id);
create index coffee_logs_logged_at_idx  on public.coffee_logs (logged_at desc);
create index bean_votes_bean_bag_id_idx on public.bean_votes (bean_bag_id);

-- ── Trigger: auto-create profile on signup ───
-- Derives display name from the local-part of the @ebi.ac.uk email.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  email_local text;
begin
  email_local := split_part(new.email, '@', 1);
  insert into public.profiles (id, username, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'user_name', email_local),
    coalesce(new.raw_user_meta_data->>'full_name', email_local),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ── Row Level Security ────────────────────────

alter table public.profiles    enable row level security;
alter table public.bean_bags   enable row level security;
alter table public.coffee_logs enable row level security;
alter table public.bean_votes  enable row level security;

-- Profiles
create policy "profiles_select_all"  on public.profiles for select using (true);
create policy "profiles_update_own"  on public.profiles for update using (auth.uid() = id);

-- Bean bags
create policy "bean_bags_select_all"  on public.bean_bags for select using (true);
create policy "bean_bags_insert_auth" on public.bean_bags for insert with check (auth.uid() is not null);
create policy "bean_bags_update_auth" on public.bean_bags for update using (auth.uid() is not null);

-- Coffee logs
create policy "coffee_logs_select_all" on public.coffee_logs for select using (true);
create policy "coffee_logs_insert_own" on public.coffee_logs for insert with check (auth.uid() = user_id);

-- Bean votes
create policy "bean_votes_select_all"  on public.bean_votes for select using (true);
create policy "bean_votes_insert_own"  on public.bean_votes for insert with check (auth.uid() = user_id);
create policy "bean_votes_update_own"  on public.bean_votes for update using (auth.uid() = user_id);
