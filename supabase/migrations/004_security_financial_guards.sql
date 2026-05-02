-- Lock down group membership, invite access, profile visibility, and money guards.

-- ── Existing data checks before stricter constraints ───────────────────────

do $$
begin
  if exists (
    select 1
    from public.group_members
    group by user_id
    having count(*) > 1
  ) then
    raise exception 'Cannot enforce one group per user: at least one user belongs to multiple groups.';
  end if;
end;
$$;

create unique index group_members_one_group_per_user_idx
  on public.group_members (user_id);

alter table public.bean_bags
  add column is_void boolean not null default false,
  add column voided_at timestamptz,
  add column voided_by uuid references public.profiles(id) on delete set null,
  alter column group_id set not null,
  add constraint bean_bags_name_length check (char_length(btrim(name)) between 1 and 100),
  add constraint bean_bags_roaster_length check (roaster is null or char_length(btrim(roaster)) <= 100),
  add constraint bean_bags_origin_length check (origin is null or char_length(btrim(origin)) <= 100),
  add constraint bean_bags_notes_length check (notes is null or char_length(btrim(notes)) <= 500),
  add constraint bean_bags_weight_limit check (weight_grams <= 5000),
  add constraint bean_bags_price_limit check (price_cents <= 100000);

alter table public.coffee_logs
  alter column group_id set not null;

alter table public.settlements
  add column reversed_at timestamptz,
  add column reversed_by uuid references public.profiles(id) on delete set null,
  add column reversal_note text,
  alter column group_id set not null,
  add constraint settlements_note_length check (note is null or char_length(btrim(note)) <= 200),
  add constraint settlements_reversal_note_length check (reversal_note is null or char_length(btrim(reversal_note)) <= 200),
  add constraint settlements_amount_limit check (amount_cents <= 1000000);

alter table public.groups
  add constraint groups_name_length check (char_length(btrim(name)) between 1 and 80);

create index bean_bags_group_active_visible_idx
  on public.bean_bags (group_id, is_active)
  where is_void = false;

create index settlements_group_open_idx
  on public.settlements (group_id)
  where reversed_at is null;

-- ── Security-definer helpers ───────────────────────────────────────────────

create or replace function public.user_shares_group_with(p_profile_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = auth.uid()
      and theirs.user_id = p_profile_id
  )
$$;

create or replace function public.get_group_for_invite(p_invite_token uuid)
returns table(id uuid, name text)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if auth.uid() is null then
    raise exception 'Unauthorized';
  end if;

  return query
    select g.id, g.name
    from public.groups g
    where g.invite_token = p_invite_token;
end;
$$;

create or replace function public.create_group(p_name text)
returns table(id uuid, name text, invite_token uuid, created_by uuid, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_name text := btrim(coalesce(p_name, ''));
  v_group public.groups%rowtype;
begin
  if v_user is null then
    raise exception 'Unauthorized';
  end if;

  if char_length(v_name) = 0 or char_length(v_name) > 80 then
    raise exception 'Group name must be 1-80 characters.';
  end if;

  if exists (select 1 from public.group_members gm where gm.user_id = v_user) then
    raise exception 'You are already in a group.';
  end if;

  insert into public.groups (name, created_by)
  values (v_name, v_user)
  returning * into v_group;

  insert into public.group_members (group_id, user_id, role)
  values (v_group.id, v_user, 'owner');

  return query
    select v_group.id, v_group.name, v_group.invite_token, v_group.created_by, v_group.created_at;
end;
$$;

create or replace function public.join_group_by_invite(p_invite_token uuid)
returns table(id uuid, name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_group_id uuid;
  v_group_name text;
begin
  if v_user is null then
    raise exception 'Unauthorized';
  end if;

  if exists (select 1 from public.group_members gm where gm.user_id = v_user) then
    raise exception 'You are already in a group.';
  end if;

  select g.id, g.name
  into v_group_id, v_group_name
  from public.groups g
  where g.invite_token = p_invite_token;

  if v_group_id is null then
    raise exception 'Invalid invite link.';
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (v_group_id, v_user, 'member');

  return query select v_group_id, v_group_name;
end;
$$;

create or replace function public.get_group_member_net_cents(p_group_id uuid, p_user_id uuid)
returns integer
language sql
security definer
set search_path = public
stable
as $$
  with bag_user_cups as (
    select
      bb.id as bag_id,
      bb.price_cents,
      bb.registered_by,
      cl.user_id,
      count(*)::bigint as cups
    from public.bean_bags bb
    join public.coffee_logs cl
      on cl.bean_bag_id = bb.id
     and cl.group_id = bb.group_id
    where bb.group_id = p_group_id
      and bb.is_active = false
      and bb.is_void = false
      and bb.registered_by is not null
    group by bb.id, bb.price_cents, bb.registered_by, cl.user_id
  ),
  bag_totals as (
    select bag_id, sum(cups)::bigint as total_cups
    from bag_user_cups
    group by bag_id
  ),
  allocated_base as (
    select
      buc.*,
      bt.total_cups,
      floor((buc.price_cents::numeric * buc.cups::numeric) / bt.total_cups::numeric)::integer as base_cents,
      ((buc.price_cents::bigint * buc.cups::bigint) % bt.total_cups)::bigint as remainder_units
    from bag_user_cups buc
    join bag_totals bt using (bag_id)
    where bt.total_cups > 0
  ),
  ranked as (
    select
      allocated_base.*,
      row_number() over (partition by bag_id order by remainder_units desc, user_id asc) as remainder_rank,
      (price_cents - sum(base_cents) over (partition by bag_id))::integer as cents_to_distribute
    from allocated_base
  ),
  consumption_entries as (
    select
      user_id,
      -1 * (base_cents + case when remainder_rank <= cents_to_distribute then 1 else 0 end)::integer as amount
    from ranked
  ),
  purchaser_entries as (
    select registered_by as user_id, price_cents::integer as amount
    from (
      select distinct bag_id, registered_by, price_cents
      from bag_user_cups
    ) credited_bags
  ),
  settlement_entries as (
    select payer_id as user_id, amount_cents::integer as amount
    from public.settlements
    where group_id = p_group_id
      and reversed_at is null
    union all
    select receiver_id as user_id, -1 * amount_cents::integer as amount
    from public.settlements
    where group_id = p_group_id
      and reversed_at is null
  ),
  entries as (
    select * from consumption_entries
    union all
    select * from purchaser_entries
    union all
    select * from settlement_entries
  )
  select coalesce(sum(amount), 0)::integer
  from entries
  where user_id = p_user_id
$$;

create or replace function public.leave_group(p_new_owner_id uuid default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_group_id uuid;
  v_role text;
  v_member_count integer;
  v_net_cents integer;
begin
  if v_user is null then
    raise exception 'Unauthorized';
  end if;

  select gm.group_id, gm.role
  into v_group_id, v_role
  from public.group_members gm
  where gm.user_id = v_user;

  if v_group_id is null then
    raise exception 'Not in a group.';
  end if;

  v_net_cents := public.get_group_member_net_cents(v_group_id, v_user);
  if abs(v_net_cents) >= 1 then
    if v_net_cents < 0 then
      raise exception 'Settle your outstanding debts before leaving.';
    else
      raise exception 'You are still owed money — settle up before leaving.';
    end if;
  end if;

  select count(*)::integer
  into v_member_count
  from public.group_members gm
  where gm.group_id = v_group_id;

  if v_member_count = 1 then
    delete from public.groups g where g.id = v_group_id;
    return;
  end if;

  if v_role = 'owner' then
    if p_new_owner_id is null then
      raise exception 'Choose a new owner before leaving.';
    end if;

    if p_new_owner_id = v_user then
      raise exception 'You cannot transfer ownership to yourself.';
    end if;

    update public.group_members gm
    set role = 'owner'
    where gm.group_id = v_group_id
      and gm.user_id = p_new_owner_id;

    if not found then
      raise exception 'Selected user is not in the group.';
    end if;
  end if;

  delete from public.group_members gm
  where gm.group_id = v_group_id
    and gm.user_id = v_user;
end;
$$;

create or replace function public.remove_group_member(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid := auth.uid();
  v_group_id uuid;
  v_target_role text;
  v_net_cents integer;
begin
  if v_owner is null then
    raise exception 'Unauthorized';
  end if;

  select gm.group_id
  into v_group_id
  from public.group_members gm
  where gm.user_id = v_owner
    and gm.role = 'owner';

  if v_group_id is null then
    raise exception 'Only the group owner can remove members.';
  end if;

  if p_user_id = v_owner then
    raise exception 'Cannot remove yourself — use Leave group instead.';
  end if;

  select gm.role
  into v_target_role
  from public.group_members gm
  where gm.group_id = v_group_id
    and gm.user_id = p_user_id;

  if v_target_role is null then
    raise exception 'Member not found in this group.';
  end if;

  if v_target_role = 'owner' then
    raise exception 'Cannot remove the group owner.';
  end if;

  v_net_cents := public.get_group_member_net_cents(v_group_id, p_user_id);
  if abs(v_net_cents) >= 1 then
    if v_net_cents < 0 then
      raise exception 'This member has unsettled debts and cannot be removed yet.';
    else
      raise exception 'This member is still owed money — settle their balance first.';
    end if;
  end if;

  delete from public.group_members gm
  where gm.group_id = v_group_id
    and gm.user_id = p_user_id;
end;
$$;

create or replace function public.undo_last_coffee_log()
returns table(id uuid, logged_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_group_id uuid;
  v_log_id uuid;
  v_logged_at timestamptz;
begin
  if v_user is null then
    raise exception 'Unauthorized';
  end if;

  select gm.group_id
  into v_group_id
  from public.group_members gm
  where gm.user_id = v_user;

  if v_group_id is null then
    raise exception 'Not in a group.';
  end if;

  select cl.id, cl.logged_at
  into v_log_id, v_logged_at
  from public.coffee_logs cl
  where cl.user_id = v_user
    and cl.group_id = v_group_id
  order by cl.logged_at desc
  limit 1;

  if v_log_id is null then
    raise exception 'No coffee log to undo.';
  end if;

  delete from public.coffee_logs cl
  where cl.id = v_log_id;

  return query select v_log_id, v_logged_at;
end;
$$;

create or replace function public.reverse_settlement(p_settlement_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_group_id uuid;
  v_role text;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if v_user is null then
    raise exception 'Unauthorized';
  end if;

  if v_note is not null and char_length(v_note) > 200 then
    raise exception 'Reversal note must be 200 characters or fewer.';
  end if;

  select gm.group_id, gm.role
  into v_group_id, v_role
  from public.group_members gm
  where gm.user_id = v_user;

  if v_group_id is null then
    raise exception 'Not in a group.';
  end if;

  update public.settlements s
  set reversed_at = now(),
      reversed_by = v_user,
      reversal_note = v_note
  where s.id = p_settlement_id
    and s.group_id = v_group_id
    and s.reversed_at is null
    and (s.payer_id = v_user or v_role = 'owner');

  if not found then
    raise exception 'Settlement not found or cannot be reversed.';
  end if;
end;
$$;

create or replace function public.finish_bean_bag(p_bean_bag_id uuid)
returns table(id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_group_id uuid;
  v_bean_id uuid;
begin
  if v_user is null then
    raise exception 'Unauthorized';
  end if;

  select gm.group_id
  into v_group_id
  from public.group_members gm
  where gm.user_id = v_user;

  if v_group_id is null then
    raise exception 'Not in a group.';
  end if;

  update public.bean_bags bb
  set is_active = false
  where bb.id = p_bean_bag_id
    and bb.group_id = v_group_id
    and bb.is_active = true
    and bb.is_void = false
  returning bb.id into v_bean_id;

  if v_bean_id is null then
    raise exception 'Active bean bag not found in your group.';
  end if;

  return query select v_bean_id;
end;
$$;

-- ── Database-level guards for money-sensitive inserts ──────────────────────

create or replace function public.assert_settlement_members()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.group_id is null then
    raise exception 'Settlement group is required.';
  end if;

  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = new.group_id
      and gm.user_id = new.payer_id
  ) then
    raise exception 'Settlement payer is not in the group.';
  end if;

  if not exists (
    select 1 from public.group_members gm
    where gm.group_id = new.group_id
      and gm.user_id = new.receiver_id
  ) then
    raise exception 'Settlement receiver is not in the group.';
  end if;

  return new;
end;
$$;

drop trigger if exists settlements_members_guard on public.settlements;
create trigger settlements_members_guard
  before insert or update of group_id, payer_id, receiver_id
  on public.settlements
  for each row execute function public.assert_settlement_members();

create or replace function public.assert_coffee_log_bean_is_active()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.group_id is null then
    raise exception 'Coffee log group is required.';
  end if;

  if new.bean_bag_id is not null and not exists (
    select 1 from public.bean_bags bb
    where bb.id = new.bean_bag_id
      and bb.group_id = new.group_id
      and bb.is_active = true
      and bb.is_void = false
  ) then
    raise exception 'Bean bag is not active in this group.';
  end if;

  return new;
end;
$$;

drop trigger if exists coffee_logs_active_bean_guard on public.coffee_logs;
create trigger coffee_logs_active_bean_guard
  before insert or update of group_id, bean_bag_id
  on public.coffee_logs
  for each row execute function public.assert_coffee_log_bean_is_active();

-- ── RLS policy hardening ───────────────────────────────────────────────────

drop policy if exists "groups_select_auth" on public.groups;
drop policy if exists "groups_insert_auth" on public.groups;

create policy "groups_select_member" on public.groups for select
  using (id = public.get_my_group_id());

drop policy if exists "group_members_insert_self" on public.group_members;
drop policy if exists "group_members_delete_self" on public.group_members;

drop policy if exists "profiles_select_all" on public.profiles;
create policy "profiles_select_self_or_group" on public.profiles for select
  using (auth.uid() = id or public.user_shares_group_with(id));

drop policy if exists "bean_bags_update_group" on public.bean_bags;
create policy "bean_bags_update_owner" on public.bean_bags for update
  using (
    exists (
      select 1 from public.group_members gm
      where gm.group_id = bean_bags.group_id
        and gm.user_id = auth.uid()
        and gm.role = 'owner'
    )
  )
  with check (
    exists (
      select 1 from public.group_members gm
      where gm.group_id = bean_bags.group_id
        and gm.user_id = auth.uid()
        and gm.role = 'owner'
    )
  );

drop policy if exists "bean_votes_update_own" on public.bean_votes;
create policy "bean_votes_update_own_group" on public.bean_votes for update
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.bean_bags bb
      where bb.id = bean_votes.bean_bag_id
        and bb.group_id = public.get_my_group_id()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.bean_bags bb
      where bb.id = bean_bag_id
        and bb.group_id = public.get_my_group_id()
    )
  );

-- ── Function execute grants ────────────────────────────────────────────────

revoke all on function public.user_shares_group_with(uuid) from public;
grant execute on function public.user_shares_group_with(uuid) to authenticated;

revoke all on function public.get_group_for_invite(uuid) from public;
grant execute on function public.get_group_for_invite(uuid) to authenticated;

revoke all on function public.create_group(text) from public;
grant execute on function public.create_group(text) to authenticated;

revoke all on function public.join_group_by_invite(uuid) from public;
grant execute on function public.join_group_by_invite(uuid) to authenticated;

revoke all on function public.get_group_member_net_cents(uuid, uuid) from public;

revoke all on function public.leave_group(uuid) from public;
grant execute on function public.leave_group(uuid) to authenticated;

revoke all on function public.remove_group_member(uuid) from public;
grant execute on function public.remove_group_member(uuid) to authenticated;

revoke all on function public.undo_last_coffee_log() from public;
grant execute on function public.undo_last_coffee_log() to authenticated;

revoke all on function public.reverse_settlement(uuid, text) from public;
grant execute on function public.reverse_settlement(uuid, text) to authenticated;

revoke all on function public.finish_bean_bag(uuid) from public;
grant execute on function public.finish_bean_bag(uuid) to authenticated;
