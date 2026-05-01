-- ── New tables ─────────────────────────────────────────────

create table public.groups (
  id           uuid default gen_random_uuid() primary key,
  name         text not null,
  invite_token uuid default gen_random_uuid() unique not null,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz default now()
);

create table public.group_members (
  group_id  uuid references public.groups(id) on delete cascade not null,
  user_id   uuid references public.profiles(id) on delete cascade not null,
  role      text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz default now(),
  primary key (group_id, user_id)
);

-- ── Helper function (must come after table exists) ────────
-- Security definer avoids recursive RLS checks on group_members.
create or replace function public.get_my_group_id()
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select group_id from public.group_members where user_id = auth.uid() limit 1
$$;

-- ── Add group_id to existing tables ───────────────────────

alter table public.bean_bags   add column group_id uuid references public.groups(id) on delete cascade;
alter table public.coffee_logs add column group_id uuid references public.groups(id) on delete cascade;
alter table public.settlements add column group_id uuid references public.groups(id) on delete cascade;

-- ── Indexes ───────────────────────────────────────────────

create index group_members_user_id_idx on public.group_members (user_id);
create index bean_bags_group_id_idx    on public.bean_bags (group_id);
create index coffee_logs_group_id_idx  on public.coffee_logs (group_id);
create index settlements_group_id_idx  on public.settlements (group_id);

-- ── Migrate existing data into a default "EBI Lab" group ──

do $$
declare
  v_group_id uuid;
  v_owner_id uuid;
begin
  select id into v_owner_id from public.profiles order by updated_at asc limit 1;
  if v_owner_id is not null then
    insert into public.groups (name, created_by)
    values ('EBI Lab', v_owner_id)
    returning id into v_group_id;

    insert into public.group_members (group_id, user_id, role)
    select v_group_id, p.id,
           case when p.id = v_owner_id then 'owner' else 'member' end
    from public.profiles p;

    update public.bean_bags   set group_id = v_group_id where group_id is null;
    update public.coffee_logs set group_id = v_group_id where group_id is null;
    update public.settlements set group_id = v_group_id where group_id is null;
  end if;
end;
$$;

-- ── RLS for new tables ─────────────────────────────────────

alter table public.groups        enable row level security;
alter table public.group_members enable row level security;

-- Any authenticated user can read any group (needed to validate invite tokens)
create policy "groups_select_auth" on public.groups for select
  using (auth.uid() is not null);

create policy "groups_insert_auth" on public.groups for insert
  with check (auth.uid() is not null and auth.uid() = created_by);

create policy "groups_update_owner" on public.groups for update
  using (
    id in (
      select gm.group_id from public.group_members gm
      where gm.user_id = auth.uid() and gm.role = 'owner'
    )
  );

-- All members of a group can see each other (security-definer fn avoids RLS recursion)
create policy "group_members_select_group" on public.group_members for select
  using (group_id = public.get_my_group_id());

create policy "group_members_insert_self" on public.group_members for insert
  with check (auth.uid() = user_id);

create policy "group_members_delete_self" on public.group_members for delete
  using (auth.uid() = user_id);

-- ── Update existing RLS to be group-scoped ─────────────────

drop policy "bean_bags_select_all"  on public.bean_bags;
drop policy "bean_bags_insert_auth" on public.bean_bags;
drop policy "bean_bags_update_auth" on public.bean_bags;

create policy "bean_bags_select_group" on public.bean_bags for select
  using (group_id = public.get_my_group_id());

create policy "bean_bags_insert_group" on public.bean_bags for insert
  with check (auth.uid() is not null and group_id = public.get_my_group_id());

create policy "bean_bags_update_group" on public.bean_bags for update
  using (auth.uid() is not null and group_id = public.get_my_group_id());

drop policy "coffee_logs_select_all" on public.coffee_logs;
drop policy "coffee_logs_insert_own" on public.coffee_logs;

create policy "coffee_logs_select_group" on public.coffee_logs for select
  using (group_id = public.get_my_group_id());

create policy "coffee_logs_insert_group" on public.coffee_logs for insert
  with check (auth.uid() = user_id and group_id = public.get_my_group_id());

drop policy "bean_votes_select_all" on public.bean_votes;
drop policy "bean_votes_insert_own" on public.bean_votes;
drop policy "bean_votes_update_own" on public.bean_votes;

create policy "bean_votes_select_group" on public.bean_votes for select
  using (
    exists (
      select 1 from public.bean_bags bb
      where bb.id = bean_votes.bean_bag_id
        and bb.group_id = public.get_my_group_id()
    )
  );

create policy "bean_votes_insert_group" on public.bean_votes for insert
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.bean_bags bb
      where bb.id = bean_bag_id
        and bb.group_id = public.get_my_group_id()
    )
  );

create policy "bean_votes_update_own" on public.bean_votes for update
  using (auth.uid() = user_id);

drop policy "settlements_select_all"   on public.settlements;
drop policy "settlements_insert_payer" on public.settlements;

create policy "settlements_select_group" on public.settlements for select
  using (group_id = public.get_my_group_id());

create policy "settlements_insert_group" on public.settlements for insert
  with check (auth.uid() = payer_id and group_id = public.get_my_group_id());
