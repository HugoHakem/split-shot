-- Test helpers shared by every test file (loaded first: files run in name order).
-- They live in the `tests` schema and are recreated on each run.

begin;
create extension if not exists pgtap with schema extensions;

create schema if not exists tests;
grant usage on schema tests to authenticated;

-- Create a user in auth.users and return their id.
create or replace function tests.create_user(p_email text default null, p_anonymous boolean default false)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, is_anonymous, created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
          p_email, p_anonymous, now(), now());
  return v_id;
end;
$$;

-- Act as a user for the rest of the transaction (or until tests.logout()).
create or replace function tests.login(p_user uuid, p_email text default null)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'email', p_email)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

create or replace function tests.logout()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end;
$$;

grant execute on all functions in schema tests to authenticated;

select plan(1);
select has_function('public', 'get_balances', 'the schema is installed');
select * from finish();
commit;
