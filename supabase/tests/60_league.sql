-- The League: coffees per member by month, and the month's awards.

begin;
select plan(10);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('alice', tests.create_user('alice@example.org')),
  ('bob', tests.create_user(null, true)),
  ('carol', tests.create_user(null, true)),
  ('dave', tests.create_user(null, true));

select tests.login((select id from ids where name = 'alice'));
select public.create_group('Lab', 'Alice');
create temp table invite as select invite_code from public.groups;
grant all on invite to authenticated;
insert into ids select 'pot_bag', public.add_supply('beans', 'Pot bag', 250, 1200, true);
insert into ids select 'milk', public.add_supply('milk', 'Whole', 1000, 120, true);

select tests.login((select id from ids where name = 'bob'));
select public.join_group((select invite_code from invite), 'Bob');
insert into ids select 'bob_bag', public.add_supply('beans', 'Bob bag', 250, 1000, false);
select public.request_top_up(500);

select tests.login((select id from ids where name = 'carol'));
select public.join_group((select invite_code from invite), 'Carol');
select public.request_top_up(2000); -- never confirmed
select public.request_top_up(800);

-- Dave joins and leaves without a coffee: not in the league.
select tests.login((select id from ids where name = 'dave'));
select public.join_group((select invite_code from invite), 'Dave');
select public.leave_group();

-- Alice confirms Bob's £5 and Carol's £8.
select tests.login((select id from ids where name = 'alice'));
select public.decide_top_up((select id from public.entries where amount_cents = 500), true);
select public.decide_top_up((select id from public.entries where amount_cents = 800), true);

-- Ratings: the pot bag (added by Alice) 5 and 4; Bob's bag a single 5 (too few to count).
select tests.login((select id from ids where name = 'bob'));
select public.rate_bean_bag((select id from ids where name = 'pot_bag'), 5);
select tests.login((select id from ids where name = 'carol'));
select public.rate_bean_bag((select id from ids where name = 'pot_bag'), 4);
select public.rate_bean_bag((select id from ids where name = 'bob_bag'), 5);

-- Coffees at set times, M = the start of this month in the group's timezone.
select tests.logout();
create temp table m as select date_trunc('month', now() at time zone 'Europe/London') as start;
insert into public.logs (group_id, participant_id, kind, supply_id, units, logged_at)
select g.id, p.id, x.kind,
       (select id from ids where name = case x.kind when 'coffee' then 'pot_bag' else 'milk' end), x.units,
       ((select start from m) + x.at) at time zone 'Europe/London'
from public.groups g
join (values
  ('Bob', 'coffee', 2, interval '1 day 9 hours'),
  ('Bob', 'coffee', 1, interval '2 days 10 hours'),
  ('Bob', 'coffee', 1, interval '-10 days'),         -- last month
  ('Bob', 'milk', 1, interval '1 day 7 hours'),      -- milk alone is not a first coffee
  ('Carol', 'coffee', 1, interval '1 day 8 hours'),  -- first of day 2
  ('Carol', 'milk', 1, interval '1 day 8 hours'),
  ('Carol', 'coffee', 1, interval '2 days 11 hours'),
  ('Carol', 'coffee', 1, interval '3 days 8 hours')  -- first of day 4
) as x(name, kind, units, at) on true
join public.participants p on p.display_name = x.name and p.group_id = g.id;
-- Everyone has been in the group for months (for Coffee deprived and the cabinet).
update public.participants set joined_at = now() - interval '90 days'
where group_id = (select group_id from public.participants where display_name = 'Bob');
update public.groups set created_at = now() - interval '90 days'
where id = (select group_id from public.participants where display_name = 'Bob');

select tests.login((select id from ids where name = 'bob'));

select results_eq(
  $$ select display_name, coffees, shots from public.get_league() $$,
  $$ values ('Carol'::text, 3::bigint, 3::bigint), ('Bob', 2, 3), ('Alice', 0, 0) $$,
  'this month: most coffees first, then shots; the leaver with none is not listed');
select results_eq($$ select display_name from public.get_league() where is_me $$, $$ values ('Bob'::text) $$,
  'marks the caller');
select is((select milk from public.get_league() where display_name = 'Carol'), 1::bigint, 'counts milk on its own');
select results_eq(
  $$ select display_name, coffees from public.get_league('last_month') $$,
  $$ values ('Bob'::text, 1::bigint), ('Alice', 0), ('Carol', 0) $$, 'last month');
select results_eq(
  $$ select display_name, coffees, shots from public.get_league('all') $$,
  $$ values ('Bob'::text, 3::bigint, 4::bigint), ('Carol', 3, 3), ('Alice', 0, 0) $$,
  'all time: a tie on coffees goes to more shots');
select throws_ok($$ select * from public.get_league('week') $$, '22023', null, 'unknown period');

-- This month: Bob and Carol had coffee, so there are awards.
select results_eq(
  $$ select award, display_name, value from public.get_league_awards() order by award $$,
  $$ values ('back_to_back'::text, 'Carol'::text, 75600::numeric), -- 21 hours, day 2 to day 3
            ('coffee_deprived', 'Bob', 2),        -- fewest coffees, in the group all month
            ('comeback_kid', 'Bob', 11),          -- 11 days since last month
            ('double_trouble', 'Bob', 1),
            ('early_bird', 'Carol', 2),           -- first coffee on days 2 and 4
            ('latte_lover', 'Bob', 1),            -- a tie on milks goes by name
            ('night_owl', 'Carol', 660),          -- 11:00 on day 3
            ('one_and_done', 'Carol', 3),
            ('snooze_button', 'Carol', 540),      -- the only one with 3+ days: 9:00 on average
            ('top_shot', 'Carol', 3) $$,
  'awards this month');
select is((select count(*) from public.get_league_awards('last_month')), 0::bigint,
  'last month: only Bob had coffee, and a league of one has no awards');
select is((select count(*) from public.get_league_awards('all') where award = 'coffee_deprived'), 0::bigint,
  'all time: no Coffee deprived');

-- The cabinet counts finished months only: give Carol a coffee last month too.
select tests.logout();
insert into public.logs (group_id, participant_id, kind, supply_id, units, logged_at)
select p.group_id, p.id, 'coffee', (select id from ids where name = 'pot_bag'), 1,
       ((select start from m) - interval '5 days') at time zone 'Europe/London'
from public.participants p where p.display_name = 'Carol';
select tests.login((select id from ids where name = 'bob'));
select results_eq(
  $$ select display_name, award, wins from public.get_trophies() order by display_name, award $$,
  $$ values ('Bob'::text, 'coffee_deprived'::text, 1::bigint), ('Bob', 'early_bird', 1),
            ('Bob', 'night_owl', 1), ('Bob', 'one_and_done', 1), ('Bob', 'top_shot', 1) $$,
  'the cabinet: last month, ties going by name; this month is not over');

select * from finish();
rollback;
