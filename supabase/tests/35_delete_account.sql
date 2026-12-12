-- Deleting your account: you leave every group, the history stays under
-- "Former member" so the money still adds up, and the account and its email go.

begin;
select plan(9);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('alice', tests.create_user('alice@example.org')),
  ('bob', tests.create_user('bob@example.org'));

select tests.login((select id from ids where name = 'alice'));
insert into ids select 'group', public.create_group('Lab', 'Alice');
create temp table invite as
  select invite_code from public.groups where id = (select id from ids where name = 'group');
grant all on invite to authenticated;
insert into ids select 'bag', public.add_supply('beans', 'Kenya AA', 250, 1200, true);

select tests.login((select id from ids where name = 'bob'));
select public.join_group((select invite_code from invite), 'Bob');
select public.log_coffee(2);

-- The owner hands the group over first.
select tests.login((select id from ids where name = 'alice'));
select throws_ok($$ select public.delete_my_account() $$, '42501', null,
  'an owner with other members hands the group over first');

select tests.login((select id from ids where name = 'bob'));
select lives_ok($$ select public.delete_my_account() $$, 'a member deletes their account');

select tests.logout();
select is((select count(*) from auth.users where email = 'bob@example.org'), 0::bigint,
  'the account and its email are gone');
select results_eq(
  $$ select display_name, user_id is null, left_at is not null from public.participants
     where kind = 'member' and display_name <> 'Alice'
       and group_id = (select id from ids where name = 'group') $$,
  $$ values ('Former member'::text, true, true) $$,
  'the history keeps an unnamed member who has left');
select is((select sum(units) from public.logs where supply_id = (select id from ids where name = 'bag')), 2::bigint, 'their coffees still count towards the bag');

select tests.login((select id from ids where name = 'alice'));
select is((select count(*) from public.get_balances() where display_name = 'Former member'), 1::bigint,
  'the group still sees what the former member owes');

-- The last member deleting their account leaves the group to be purged.
select lives_ok($$ select public.delete_my_account() $$, 'the last member deletes their account');
select tests.logout();
select isnt((select deleted_at from public.groups where id = (select id from ids where name = 'group')), null,
  'the group enters its 30-day deletion window');
select is((select count(*) from auth.users where id in (select id from ids where name in ('alice', 'bob'))), 0::bigint, 'both accounts are gone');

select * from finish();
rollback;
