alter table public.bean_bags
  add column if not exists finished_at timestamptz,
  add column if not exists finished_by uuid references public.profiles(id) on delete set null;

-- Existing finished bags did not record when they were closed. Treat migration
-- time as the start of their reopen window because no older timestamp exists.
update public.bean_bags
set finished_at = now()
where is_active = false
  and is_void = false
  and finished_at is null;

create or replace function public.member_has_active_bean_bag_involvement(
  p_group_id uuid,
  p_user_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.bean_bags bb
    where bb.group_id = p_group_id
      and bb.is_active = true
      and bb.is_void = false
      and bb.registered_by = p_user_id
  ) or exists (
    select 1
    from public.coffee_logs cl
    join public.bean_bags bb
      on bb.id = cl.bean_bag_id
     and bb.group_id = cl.group_id
    where cl.group_id = p_group_id
      and cl.user_id = p_user_id
      and bb.is_active = true
      and bb.is_void = false
  )
$$;

create or replace function public.bean_bag_has_departed_participant(
  p_group_id uuid,
  p_bean_bag_id uuid
)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  with participants as (
    select bb.registered_by as user_id
    from public.bean_bags bb
    where bb.id = p_bean_bag_id
      and bb.group_id = p_group_id
      and bb.registered_by is not null
    union
    select cl.user_id
    from public.coffee_logs cl
    where cl.group_id = p_group_id
      and cl.bean_bag_id = p_bean_bag_id
  )
  select exists (
    select 1
    from participants p
    left join public.group_members gm
      on gm.group_id = p_group_id
     and gm.user_id = p.user_id
    where gm.user_id is null
  )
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

  if public.member_has_active_bean_bag_involvement(v_group_id, v_user) then
    raise exception 'Finish or void active bean bags you bought or logged before leaving.';
  end if;

  v_net_cents := public.get_group_member_net_cents(v_group_id, v_user);
  if abs(v_net_cents) >= 1 then
    if v_net_cents < 0 then
      raise exception 'Settle your outstanding debts before leaving.';
    else
      raise exception 'You are still owed money - settle up before leaving.';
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
    raise exception 'Cannot remove yourself - use Leave group instead.';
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

  if public.member_has_active_bean_bag_involvement(v_group_id, p_user_id) then
    raise exception 'This member bought or logged active bean bags. Finish or void those bags before removing them.';
  end if;

  v_net_cents := public.get_group_member_net_cents(v_group_id, p_user_id);
  if abs(v_net_cents) >= 1 then
    if v_net_cents < 0 then
      raise exception 'This member has unsettled debts and cannot be removed yet.';
    else
      raise exception 'This member is still owed money - settle their balance first.';
    end if;
  end if;

  delete from public.group_members gm
  where gm.group_id = v_group_id
    and gm.user_id = p_user_id;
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
  set is_active = false,
      finished_at = now(),
      finished_by = v_user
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

create or replace function public.reopen_bean_bag(p_bean_bag_id uuid)
returns table(id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_group_id uuid;
  v_bean_id uuid;
  v_finished_at timestamptz;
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

  select bb.id, bb.finished_at
  into v_bean_id, v_finished_at
  from public.bean_bags bb
  where bb.id = p_bean_bag_id
    and bb.group_id = v_group_id
    and bb.is_active = false
    and bb.is_void = false;

  if v_bean_id is null then
    raise exception 'Finished bean bag not found in your group.';
  end if;

  if v_finished_at is null or v_finished_at < now() - interval '7 days' then
    raise exception 'Bean bags can only be reopened within 7 days of being marked finished.';
  end if;

  if public.bean_bag_has_departed_participant(v_group_id, p_bean_bag_id) then
    raise exception 'Cannot reopen a bean bag after someone involved has left the group.';
  end if;

  update public.bean_bags bb
  set is_active = true,
      finished_at = null,
      finished_by = null
  where bb.id = p_bean_bag_id
    and bb.group_id = v_group_id
  returning bb.id into v_bean_id;

  return query select v_bean_id;
end;
$$;

revoke all on function public.member_has_active_bean_bag_involvement(uuid, uuid) from public;
revoke all on function public.bean_bag_has_departed_participant(uuid, uuid) from public;

revoke all on function public.leave_group(uuid) from public;
grant execute on function public.leave_group(uuid) to authenticated;

revoke all on function public.remove_group_member(uuid) from public;
grant execute on function public.remove_group_member(uuid) to authenticated;

revoke all on function public.finish_bean_bag(uuid) from public;
grant execute on function public.finish_bean_bag(uuid) to authenticated;

revoke all on function public.reopen_bean_bag(uuid) from public;
grant execute on function public.reopen_bean_bag(uuid) to authenticated;
