-- Limits against floods: generous for real use, firm against a script in a loop.

begin;
select plan(9);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values ('alice', tests.create_user('alice@example.org'));

select tests.login((select id from ids where name = 'alice'));
insert into ids select 'lab', public.create_group('Lab', 'Alice');
select tests.use_group((select id from ids where name = 'lab'));

-- Your name: three changes a day.
select public.set_display_name('Ali');
select public.set_display_name('Alicia');
select lives_ok($$ select public.set_display_name('Alice') $$, 'three name changes a day');
select throws_ok($$ select public.set_display_name('Al') $$, '54000', null, 'not a fourth');

-- Coffees: fifteen a day (undone ones aside), with a cap on taps altogether.
select public.add_supply('beans', 'House', 1000, 2000, true);
select public.log_coffee(1) from generate_series(1, 14);
select lives_ok($$ select public.log_coffee(2) $$, 'fifteen coffees a day');
select throws_ok($$ select public.log_coffee(1) $$, '54000', null, 'not a sixteenth');
select public.undo_last_log();
select lives_ok($$ select public.log_coffee(1) $$, 'an undone one makes room again');

-- The shelf: ten open at most (one bag is open already).
select public.add_supply('milk', 'Milk ' || n, 1000, 100, true) from generate_series(1, 9) n;
select throws_ok($$ select public.add_supply('milk', 'One more', 1000, 100, true) $$, '54000', null,
  'ten open on the shelf at most');

-- Starting groups: three a day per person (the Lab was the first).
select public.create_group('Second', 'Alice');
select lives_ok($$ select public.create_group('Third', 'Alice') $$, 'three groups a day');
select throws_ok($$ select public.create_group('Fourth', 'Alice') $$, '54000', null, 'not a fourth today');

-- Ten groups at most, however they came (as if started on other days).
select tests.logout();
update public.audit_events set created_at = created_at - interval '2 days' where action = 'group.create';
insert into public.groups (id, name, invite_code)
select gen_random_uuid(), 'Old ' || n, 'old' || n from generate_series(1, 7) n;
insert into public.participants (group_id, kind, user_id, display_name)
select g.id, 'member', (select id from ids where name = 'alice'), 'Alice'
from public.groups g where g.name like 'Old %';
select tests.login((select id from ids where name = 'alice'));
select throws_ok($$ select public.create_group('Eleventh', 'Alice') $$, '54000', null, 'ten groups at most');

select * from finish();
rollback;
