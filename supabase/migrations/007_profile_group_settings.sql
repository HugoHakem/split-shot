update public.profiles
set full_name = null
where full_name is not null
  and btrim(full_name) = '';

update public.profiles
set full_name = left(btrim(full_name), 80)
where full_name is not null
  and char_length(btrim(full_name)) > 80;

alter table public.profiles
  add constraint profiles_full_name_length check (
    full_name is null or char_length(btrim(full_name)) between 1 and 80
  );

create or replace function public.update_profile_display_name(p_full_name text)
returns table(id uuid, full_name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_name text := btrim(coalesce(p_full_name, ''));
begin
  if v_user is null then
    raise exception 'Unauthorized';
  end if;

  if char_length(v_name) = 0 or char_length(v_name) > 80 then
    raise exception 'Display name must be 1-80 characters.';
  end if;

  return query
    update public.profiles p
    set full_name = v_name,
        updated_at = now()
    where p.id = v_user
    returning p.id, p.full_name;
end;
$$;

create or replace function public.rename_group(p_name text)
returns table(id uuid, name text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_group_id uuid;
  v_role text;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_user is null then
    raise exception 'Unauthorized';
  end if;

  if char_length(v_name) = 0 or char_length(v_name) > 80 then
    raise exception 'Group name must be 1-80 characters.';
  end if;

  select gm.group_id, gm.role
  into v_group_id, v_role
  from public.group_members gm
  where gm.user_id = v_user;

  if v_group_id is null then
    raise exception 'Not in a group.';
  end if;

  if v_role <> 'owner' then
    raise exception 'Only the group owner can rename the group.';
  end if;

  return query
    update public.groups g
    set name = v_name
    where g.id = v_group_id
    returning g.id, g.name;
end;
$$;

create or replace function public.transfer_group_ownership(p_new_owner_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_group_id uuid;
  v_role text;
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

  if v_role <> 'owner' then
    raise exception 'Only the group owner can transfer ownership.';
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

  update public.group_members gm
  set role = 'member'
  where gm.group_id = v_group_id
    and gm.user_id = v_user;
end;
$$;

revoke all on function public.update_profile_display_name(text) from public;
grant execute on function public.update_profile_display_name(text) to authenticated;

revoke all on function public.rename_group(text) from public;
grant execute on function public.rename_group(text) to authenticated;

revoke all on function public.transfer_group_ownership(uuid) from public;
grant execute on function public.transfer_group_ownership(uuid) to authenticated;
