-- "I'm already in this group": taking over your own name on a new phone.

begin;
select plan(10);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('alice', tests.create_user('alice@example.org')),
  ('bob', tests.create_user(null, true)),
  ('bob_new_phone', tests.create_user(null, true)),
  ('stranger', tests.create_user(null, true)),
  ('carol', tests.create_user('carol@example.org'));

select tests.login((select id from ids where name = 'alice'));
select public.create_group('Lab', 'Alice');
create temp table invite as select invite_code from public.groups;
grant all on invite to authenticated;

select tests.login((select id from ids where name = 'bob'));
select public.join_group((select invite_code from invite), 'Bob');
insert into ids select 'bob_p', id from public.participants where display_name = 'Bob';

-- Carol added an email: she can sign in from any phone, so the link cannot take her place.
select tests.login((select id from ids where name = 'carol'));
select public.join_group((select invite_code from invite), 'Carol');
insert into ids select 'carol_p', id from public.participants where display_name = 'Carol';

-- On the new phone, Bob sees who is in the group and who can be reclaimed.
select tests.login((select id from ids where name = 'bob_new_phone'));
select results_eq(
  $$ select display_name, reclaimable from public.get_invite_members((select invite_code from invite)) $$,
  $$ values ('Alice'::text, false), ('Bob', true), ('Carol', false) $$,
  'members are listed; the owner/treasurer and members with an email are not reclaimable');
select is((select count(*) from public.get_invite_members('wrong')), 0::bigint, 'a wrong code lists nobody');

select throws_ok(
  $$ select public.reclaim_member((select invite_code from invite),
       (select participant_id from public.get_invite_members((select invite_code from invite)) where display_name = 'Alice')) $$,
  '42501', null, 'the owner/treasurer cannot be reclaimed');
select throws_ok(
  $$ select public.reclaim_member((select invite_code from invite), (select id from ids where name = 'carol_p')) $$,
  '42501', null, 'a member with an email cannot be taken over with the link');

select lives_ok(
  $$ select public.reclaim_member((select invite_code from invite), (select id from ids where name = 'bob_p')) $$,
  'Bob reclaims his name on the new phone');
select is((select me.id from public.participants me where me.user_id = auth.uid()),
  (select id from ids where name = 'bob_p'), 'the new phone is now Bob (same history)');
select ok(exists (select 1 from public.audit_events where action = 'member.new_device'),
  'the move is recorded in the activity');

-- The old phone lost access.
select tests.login((select id from ids where name = 'bob'));
select is(public.my_group_id(), null, 'the old phone is no longer in the group');

-- A phone already in the group cannot take over someone else.
select tests.login((select id from ids where name = 'bob_new_phone'));
select throws_ok(
  $$ select public.reclaim_member((select invite_code from invite), (select id from ids where name = 'bob_p')) $$,
  '23505', null, 'a phone already in the group cannot reclaim');

-- Without being signed in, nothing is listed.
select tests.logout();
set local role anon;
select throws_ok($$ select * from public.get_invite_members('x') $$, '42501', null, 'anonymous visitors cannot list members');

select * from finish();
rollback;
