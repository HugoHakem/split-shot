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
  set is_active = true
  where bb.id = p_bean_bag_id
    and bb.group_id = v_group_id
    and bb.is_active = false
    and bb.is_void = false
  returning bb.id into v_bean_id;

  if v_bean_id is null then
    raise exception 'Finished bean bag not found in your group.';
  end if;

  return query select v_bean_id;
end;
$$;

revoke all on function public.reopen_bean_bag(uuid) from public;
grant execute on function public.reopen_bean_bag(uuid) to authenticated;
