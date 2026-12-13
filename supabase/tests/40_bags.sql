-- Reading bags and today's shots, as the Cup and Bags screens do.
-- Bag: £12.00, 250 g at 8 g per shot → 31 expected shots → ~38.71p per shot.

begin;
select plan(35);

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
insert into ids select 'bag', public.add_supply('beans', 'Kenya AA', 250, 1200, true, null, null, array['Blueberry', 'jasmine']);

select tests.login((select id from ids where name = 'bob'));
select public.join_group((select invite_code from invite), 'Bob');

select throws_ok($$ select public.log_coffee(3) $$, '22023', null, 'a shot is single or double');
select public.log_coffee(2);
select public.log_coffee(1);
-- Everything in a test shares one timestamp; make the double a minute older.
select tests.logout();
update public.logs set logged_at = logged_at - interval '1 minute' where units = 2;
select tests.login((select id from ids where name = 'bob'));

select results_eq(
  $$ select expected_units, units_logged, my_units, my_logs, unit_cents, from_pot, paid_by_me from public.get_supplies() $$,
  $$ values (31, 3::bigint, 3::bigint, 2::bigint, 38.71::numeric, true, false) $$,
  'open bag: expected shots, shots so far, estimated cost per shot');

select results_eq($$ select kind, units from public.get_my_day() $$,
  $$ values ('coffee'::text, 1::smallint), ('coffee', 2::smallint) $$, 'today: newest first');

-- Undo the latest shot.
select lives_ok($$ select public.undo_last_log() $$, 'undo the last shot');
select is((select count(*) from public.get_my_day()), 1::bigint, 'the undone shot is gone from today');
select is((select units_logged from public.get_supplies()), 2::bigint, 'and from the bag');

-- Rate it.
select public.rate_bean_bag((select id from ids where name = 'bag'), 4);
select results_eq($$ select avg_rating, rating_count, my_rating from public.get_supplies() $$,
  $$ values (4.0::numeric, 1::bigint, 4::smallint) $$, 'ratings');
select public.rate_bean_bag((select id from ids where name = 'bag'));
select results_eq($$ select avg_rating, rating_count, my_rating from public.get_supplies() $$,
  $$ values (null::numeric, 0::bigint, null::smallint) $$, 'a rating taken back');
select public.rate_bean_bag((select id from ids where name = 'bag'), 4);

-- Tasting notes: five per bag at most, those printed on it first; picking one is
-- agreeing with it. Tidied to lower case.
create temp view bag_notes_of as select note from public.bag_notes where supply_id = (select id from ids where name = 'bag');
grant select on bag_notes_of to authenticated;
select is((select notes from public.get_supplies()),
  '[{"note": "blueberry", "count": 0, "mine": false, "on_bag": true}, {"note": "jasmine", "count": 0, "mine": false, "on_bag": true}]'::jsonb,
  'the notes printed on the bag');
select is(public.toggle_bean_note((select id from ids where name = 'bag'), 'blueberry'), true, 'pick a note: agree with it');
select is(public.toggle_bean_note((select id from ids where name = 'bag'), '  Red   Berries '), true,
  'add your own word');
select throws_ok($$ select public.toggle_bean_note((select id from ids where name = 'bag'), 'see https://x.io') $$,
  '22023', null, 'a note is letters only');
select is((select notes from public.get_supplies()),
  '[{"note": "blueberry", "count": 1, "mine": true, "on_bag": true}, {"note": "red berries", "count": 1, "mine": true, "on_bag": false}, {"note": "jasmine", "count": 0, "mine": false, "on_bag": true}]'::jsonb,
  'notes are tidied and counted, mine marked, most picked first');
select is(public.toggle_bean_note((select id from ids where name = 'bag'), 'Red Berries'), false,
  'pick it again to unpick it');
select is((select count(*) from bag_notes_of where note = 'red berries'), 0::bigint, 'a word nobody picks goes');
select public.toggle_bean_note((select id from ids where name = 'bag'), 'Blueberry');
select is((select count(*) from bag_notes_of where note = 'blueberry'), 1::bigint, 'notes printed on the bag stay');
select public.toggle_bean_note((select id from ids where name = 'bag'), n) from unnest(array['nutty', 'caramel', 'smooth']) n;
select throws_ok($$ select public.toggle_bean_note((select id from ids where name = 'bag'), 'floral') $$,
  '22023', null, 'five notes per bag');
select throws_ok($$ select public.remove_bean_note((select id from ids where name = 'bag'), 'nutty') $$,
  '42501', null, 'only the owner, or whoever added the bag, removes notes');
select tests.login((select id from ids where name = 'alice'));
select lives_ok($$ select public.remove_bean_note((select id from ids where name = 'bag'), 'Nutty') $$,
  'the owner removes a note, with its picks');
select is((select count(*) from bag_notes_of), 4::bigint, 'room for another note');
select tests.login((select id from ids where name = 'bob'));

-- Bob bought a bag himself.
insert into ids select 'mine', public.add_supply('beans', 'My own', 250, 1000, false);
select is((select paid_by_me from public.get_supplies() where name = 'My own'), true, 'a member can add a bag they paid for');

-- Emptied into the grinder's tank: only a label, the bag stays open.
select lives_ok($$ select public.set_in_grinder((select id from ids where name = 'mine')) $$,
  'a bag emptied into the grinder');
select isnt((select in_grinder_at from public.get_supplies() where name = 'My own'), null,
  'shows as in the grinder');
select lives_ok($$ select public.log_coffee(1, (select id from ids where name = 'mine')) $$,
  'and is still logged from');
select public.set_in_grinder((select id from ids where name = 'mine'), false);
select is((select in_grinder_at from public.get_supplies() where name = 'My own'), null,
  'taken back out (marked by mistake)');

-- Finish the pot bag: the final cost per shot is the price over the shots actually logged.
select tests.login((select id from ids where name = 'alice'));
select public.finish_supply((select id from ids where name = 'bag'));
select is((select unit_cents from public.get_supplies() where name = 'Kenya AA'), 600.00::numeric,
  'finished: £12 over 2 shots = £6 per shot');
select is((select name from public.get_supplies() limit 1), 'My own', 'open bags are listed first');
select throws_ok($$ select public.set_in_grinder((select id from ids where name = 'bag')) $$,
  'P0002', null, 'a finished bag cannot go into the grinder');

-- Reopening: the treasurer (here the owner), or whoever finished it, within a day.
select tests.login((select id from ids where name = 'bob'));
select is((select can_reopen from public.get_supplies() where name = 'Kenya AA'), false,
  'a member cannot reopen a bag someone else finished');
select throws_ok($$ select public.reopen_supply((select id from ids where name = 'bag')) $$,
  '42501', null, 'nor reopen it');
select public.set_in_grinder((select id from ids where name = 'mine'));
select public.finish_supply((select id from ids where name = 'mine'));
select isnt((select in_grinder_at from public.get_supplies() where name = 'My own'), null,
  'finishing a bag from the grinder keeps when it went in');
select is((select can_reopen from public.get_supplies() where name = 'My own'), true,
  'whoever finished a bag can reopen it');
select lives_ok($$ select public.reopen_supply((select id from ids where name = 'mine')) $$,
  'and does');
select public.finish_supply((select id from ids where name = 'mine'));
select tests.logout();
update public.supplies set finished_at = finished_at - interval '2 days' where id = (select id from ids where name = 'mine');
select tests.login((select id from ids where name = 'bob'));
select throws_ok($$ select public.reopen_supply((select id from ids where name = 'mine')) $$,
  '42501', null, 'but not after a day: people may have paid on its split');
select tests.login((select id from ids where name = 'alice'));
select lives_ok($$ select public.reopen_supply((select id from ids where name = 'mine')) $$,
  'the treasurer still can');

select * from finish();
rollback;
