create table public.audit_events (
  id uuid default gen_random_uuid() primary key,
  group_id uuid references public.groups(id) on delete cascade not null,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null check (action in (
    'coffee.undo',
    'bean.update',
    'bean.finish',
    'bean.reopen',
    'bean.deactivate',
    'settlement.create',
    'settlement.reverse'
  )),
  target_type text not null check (char_length(btrim(target_type)) between 1 and 40),
  target_id uuid,
  summary text not null check (char_length(btrim(summary)) between 1 and 160),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz default now() not null
);

create index audit_events_group_created_idx
  on public.audit_events (group_id, created_at desc);

alter table public.audit_events enable row level security;

create policy "audit_events_select_group" on public.audit_events for select
  using (group_id = public.get_my_group_id());

create or replace function public.audit_bean_bag_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text;
  v_summary text;
begin
  if old.is_void = false and new.is_void = true then
    v_action := 'bean.deactivate';
    v_summary := 'Deactivated bean bag "' || new.name || '".';
  elsif old.is_active = true and new.is_active = false then
    v_action := 'bean.finish';
    v_summary := 'Marked bean bag "' || new.name || '" finished.';
  elsif old.is_active = false and new.is_active = true then
    v_action := 'bean.reopen';
    v_summary := 'Reopened bean bag "' || new.name || '".';
  elsif old.name is distinct from new.name
     or old.roaster is distinct from new.roaster
     or old.origin is distinct from new.origin
     or old.notes is distinct from new.notes
     or old.weight_grams is distinct from new.weight_grams
     or old.price_cents is distinct from new.price_cents then
    v_action := 'bean.update';
    v_summary := 'Updated bean bag "' || new.name || '".';
  else
    return new;
  end if;

  insert into public.audit_events (group_id, actor_id, action, target_type, target_id, summary, metadata)
  values (
    new.group_id,
    auth.uid(),
    v_action,
    'bean_bag',
    new.id,
    v_summary,
    jsonb_build_object(
      'name', new.name,
      'old_name', old.name,
      'price_cents', new.price_cents,
      'old_price_cents', old.price_cents,
      'weight_grams', new.weight_grams,
      'old_weight_grams', old.weight_grams
    )
  );

  return new;
end;
$$;

drop trigger if exists bean_bags_audit_changes on public.bean_bags;
create trigger bean_bags_audit_changes
  after update on public.bean_bags
  for each row execute function public.audit_bean_bag_changes();

create or replace function public.audit_settlement_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.audit_events (group_id, actor_id, action, target_type, target_id, summary, metadata)
    values (
      new.group_id,
      auth.uid(),
      'settlement.create',
      'settlement',
      new.id,
      'Recorded a settlement.',
      jsonb_build_object(
        'amount_cents', new.amount_cents,
        'payer_id', new.payer_id,
        'receiver_id', new.receiver_id
      )
    );
    return new;
  end if;

  if old.reversed_at is null and new.reversed_at is not null then
    insert into public.audit_events (group_id, actor_id, action, target_type, target_id, summary, metadata)
    values (
      new.group_id,
      auth.uid(),
      'settlement.reverse',
      'settlement',
      new.id,
      'Reversed a settlement.',
      jsonb_build_object(
        'amount_cents', new.amount_cents,
        'payer_id', new.payer_id,
        'receiver_id', new.receiver_id
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists settlements_audit_insert on public.settlements;
create trigger settlements_audit_insert
  after insert on public.settlements
  for each row execute function public.audit_settlement_changes();

drop trigger if exists settlements_audit_reverse on public.settlements;
create trigger settlements_audit_reverse
  after update of reversed_at on public.settlements
  for each row execute function public.audit_settlement_changes();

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
  v_bean_bag_id uuid;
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

  select cl.id, cl.logged_at, cl.bean_bag_id
  into v_log_id, v_logged_at, v_bean_bag_id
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

  insert into public.audit_events (group_id, actor_id, action, target_type, target_id, summary, metadata)
  values (
    v_group_id,
    v_user,
    'coffee.undo',
    'coffee_log',
    v_log_id,
    'Undid a coffee log.',
    jsonb_build_object(
      'logged_at', v_logged_at,
      'bean_bag_id', v_bean_bag_id
    )
  );

  return query select v_log_id, v_logged_at;
end;
$$;

revoke all on function public.undo_last_coffee_log() from public;
grant execute on function public.undo_last_coffee_log() to authenticated;
