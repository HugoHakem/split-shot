-- Several groups per person (as in Spliit): each request names its group in the
-- x-group-id header, and everything is scoped to that group.

begin;
select plan(13);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('alice', tests.create_user('alice@example.org')),
  ('bob', tests.create_user('bob@example.org')),
  ('carol', tests.create_user('carol@example.org'));

select tests.login((select id from ids where name = 'alice'));
insert into ids select 'lab_a', public.create_group('Lab A', 'Alice');
select tests.login((select id from ids where name = 'bob'));
insert into ids select 'lab_b', public.create_group('Lab B', 'Bob');
create temp table invite as select invite_code from public.groups;
grant all on invite to authenticated;
select tests.login((select id from ids where name = 'carol'));
insert into ids select 'lab_c', public.create_group('Lab C', 'Carol');

-- Alice joins a second group, under another name.
select tests.login((select id from ids where name = 'alice'));
select is(public.join_group((select invite_code from invite), 'Ali'), (select id from ids where name = 'lab_b'),
  'joining a second group');
select is(public.join_group((select invite_code from invite), 'Ali'), (select id from ids where name = 'lab_b'),
  'joining it again changes nothing');
select results_eq($$ select name, display_name from public.get_my_groups() $$,
  $$ values ('Lab A'::text, 'Alice'::text), ('Lab B'::text, 'Ali'::text) $$, 'both groups are listed');

-- Naming no group is ambiguous once you are in several.
select is(public.my_group_id(), null, 'no group named: reads show nothing');
select throws_ok($$ select public.request_top_up(500) $$, '22023', 'Choose a group first.',
  'no group named: actions are refused');

-- Each request is scoped to the group it names.
select tests.use_group((select id from ids where name = 'lab_a'));
select results_eq($$ select name from public.groups $$, $$ values ('Lab A'::text) $$, 'Lab A sees only Lab A');
insert into ids select 'kenya', public.add_supply('beans', 'Kenya', 250, 1200, true);
select lives_ok($$ select public.log_coffee(2) $$, 'a coffee in Lab A');

select tests.use_group((select id from ids where name = 'lab_b'));
select results_eq($$ select display_name from public.participants where kind = 'member' order by display_name $$,
  $$ values ('Ali'::text), ('Bob'::text) $$, 'Lab B sees its own members');
select throws_ok($$ select public.log_coffee(2) $$, 'P0002', 'There is no open bag to log from.',
  'Lab A''s bag is not on Lab B''s shelf');
select throws_ok($$ select public.log_coffee(2, (select id from ids where name = 'kenya')) $$, 'P0002', null,
  'nor can it be named from Lab B');

-- Naming a group you are not in grants nothing.
select tests.use_group((select id from ids where name = 'lab_c'));
select is((select count(*) from public.groups), 0::bigint, 'a group you are not in shows nothing');

-- Leaving one group keeps the other.
select tests.use_group((select id from ids where name = 'lab_b'));
select public.leave_group();
select tests.login((select id from ids where name = 'alice'));
select is(public.my_group_id(), (select id from ids where name = 'lab_a'), 'one group left: no need to name it');
select is((select count(*) from public.logs where kind = 'coffee'), 1::bigint, 'Lab A''s coffee is still there');

select * from finish();
rollback;
