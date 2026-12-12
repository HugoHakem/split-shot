-- Milk as its own supply and its own log, and choosing between open supplies.
-- Oat: £2.00, 2000 ml at 150 ml a portion → 13 portions → ~15.38p a portion.

begin;
select plan(14);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('alice', tests.create_user('alice@example.org')),
  ('bob', tests.create_user(null, true));

select tests.login((select id from ids where name = 'alice'));
select public.create_group('Lab', 'Alice');

-- The amounts below are worked out for 8 g single shots (new groups count 9 g).
select tests.logout();
update public.groups set grams_per_unit = 8;
select tests.login((select id from ids where name = 'alice'));
create temp table invite as select invite_code from public.groups;
grant all on invite to authenticated;
select public.request_top_up(1000);
select public.decide_top_up((select id from public.entries where kind = 'top_up'), true);
insert into ids select 'kenya', public.add_supply('beans', 'Kenya', 250, 1200, true);
insert into ids select 'oat', public.add_supply('milk', 'Oat', 2000, 200, true, 'ignored', 'ignored');

select results_eq(
  $$ select kind, roaster, expected_units, unit_cents from public.get_supplies() where name = 'Oat' $$,
  $$ values ('milk'::text, null::text, 13, 15.38::numeric) $$,
  'milk: no roaster, portions by volume, estimated cost per portion');

select tests.login((select id from ids where name = 'bob'));
select public.join_group((select invite_code from invite), 'Bob');

-- Milk is its own tap, in either order around a coffee.
select public.log_milk();
select public.log_coffee(2);
select results_eq($$ select kind, units from public.get_my_day() order by kind $$,
  $$ values ('coffee'::text, 2::smallint), ('milk', 1::smallint) $$, 'a coffee and a milk, logged apart');
select is((select units_logged from public.get_supplies() where name = 'Oat'), 1::bigint, 'the milk came from the only one open');
select results_eq(
  $$ select open_units, estimate_cents from public.get_balances() where display_name = 'Bob' $$,
  $$ values (3::bigint, 93::bigint) $$, 'the estimate covers milk too: 2 × 38.71p + 15.38p');

-- A second bag and a second milk: now the caller must choose.
select tests.login((select id from ids where name = 'alice'));
insert into ids select 'ethiopia', public.add_supply('beans', 'Ethiopia', 250, 1400, true);
insert into ids select 'whole', public.add_supply('milk', 'Whole', 1000, 100, true);
select tests.login((select id from ids where name = 'bob'));
select throws_ok($$ select public.log_coffee(1) $$, '22023', null, 'two bags open: pick one');
select throws_ok($$ select public.log_milk() $$, '22023', null, 'two milks open: pick one');
select lives_ok($$ select public.log_coffee(1, (select id from ids where name = 'ethiopia')) $$, 'log from the chosen bag');
select lives_ok($$ select public.log_milk((select id from ids where name = 'whole')) $$, 'log from the chosen milk');
select throws_ok($$ select public.log_coffee(1, (select id from ids where name = 'oat')) $$, 'P0002', null,
  'milk is not a bag of beans');

-- Undo takes back the latest tap, milk included.
select tests.logout();
-- Everything in a test shares one timestamp: make all but the whole milk older.
update public.logs set logged_at = logged_at - interval '1 minute'
where supply_id is distinct from (select id from ids where name = 'whole');
select tests.login((select id from ids where name = 'bob'));
select public.undo_last_log();
select is((select units_logged from public.get_supplies() where name = 'Whole'), 0::bigint, 'undo voided the milk');

-- Finishing the oat milk splits it by portions: Bob had the only one.
select tests.login((select id from ids where name = 'alice'));
select public.finish_supply((select id from ids where name = 'oat'));
select is((select unit_cents from public.get_supplies() where name = 'Oat'), 200.00::numeric, 'Bob pays the whole carton');

-- With no milk open, milk cannot be logged (as coffee needs a bag).
select public.void_supply((select id from ids where name = 'whole'));
select tests.login((select id from ids where name = 'bob'));
select throws_ok($$ select public.log_milk() $$, 'P0002', 'There is no open milk to log from.', 'no milk open');
select is((select count(*) from public.logs where kind = 'milk' and supply_id is null), 0::bigint,
  'nothing logged without a supply');

select throws_ok($$ select public.rate_bean_bag((select id from ids where name = 'oat'), 5) $$, 'P0002', null,
  'milk is not rated');

select * from finish();
rollback;
