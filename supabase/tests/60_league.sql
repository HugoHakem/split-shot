-- The League: coffees per member by month, and the month's awards.

begin;
select plan(8);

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

select results_eq(
  $$ select award, display_name, value, detail from public.get_league_awards() order by award $$,
  $$ values ('early_bird'::text, 'Carol'::text, 2::numeric, null::text),
            ('generous', 'Bob', 1500, null),
            ('taste', 'Alice', 4.5, 'Pot bag') $$,
  'awards: first coffee of the day; own bag + confirmed top-ups; picked the best-rated bag (2+ ratings)');
select results_eq(
  $$ select award, display_name from public.get_league_awards('last_month') $$,
  $$ values ('early_bird'::text, 'Bob'::text) $$, 'last month: only the early bird');

select * from finish();
rollback;
