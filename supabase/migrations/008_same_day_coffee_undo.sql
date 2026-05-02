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
    and cl.logged_at >= date_trunc('day', now())
  order by cl.logged_at desc
  limit 1;

  if v_log_id is null then
    raise exception 'No coffee log from today to undo.';
  end if;

  delete from public.coffee_logs cl
  where cl.id = v_log_id;

  return query select v_log_id, v_logged_at;
end;
$$;

revoke all on function public.undo_last_coffee_log() from public;
grant execute on function public.undo_last_coffee_log() to authenticated;
