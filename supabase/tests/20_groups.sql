-- Groups: creation rules, joining, ownership, leaving, deletion and restore.

begin;
select plan(17);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('owner', tests.create_user('owner@example.org')),
  ('guest', tests.create_user(null, true)),
  ('other', tests.create_user('someone@gmail.com')),
  ('unconfirmed', tests.create_user('claims@example.org', false, false));

-- Group creation follows the deployment setting.
update public.settings set group_creation = 'closed';
select tests.login((select id from ids where name = 'owner'), 'owner@example.org');
select throws_ok($$ select public.create_group('Lab', 'Owner') $$, '42501', null, 'closed: nobody creates groups');

select tests.logout();
update public.settings set group_creation = 'allowlist', group_creation_allowlist = '{example.org}';
select tests.login((select id from ids where name = 'other'), 'someone@gmail.com');
select throws_ok($$ select public.create_group('Lab', 'Other') $$, '42501', null, 'allowlist: other domains are refused');
select tests.login((select id from ids where name = 'guest'));
select throws_ok($$ select public.create_group('Lab', 'Guest') $$, '42501', null, 'allowlist: anonymous users are refused');
select tests.login((select id from ids where name = 'unconfirmed'), 'claims@example.org');
select throws_ok($$ select public.create_group('Lab', 'Claimer') $$, '42501', null, 'allowlist: an unconfirmed email does not count');
select tests.login((select id from ids where name = 'owner'), 'owner@example.org');
select lives_ok($$ select public.create_group('Lab 3', 'Owner') $$, 'allowlist: a listed domain can create a group');

create temp table invite as select invite_code from public.groups;
grant all on invite to authenticated;

-- Joining.
select tests.login((select id from ids where name = 'guest'));
select throws_ok($$ select public.join_group('nope', 'Guest') $$, 'P0002', null, 'a wrong invite code is refused');
select results_eq($$ select group_name, member_count from public.get_invite_preview((select invite_code from invite)) $$,
  $$ values ('Lab 3'::text, 1::bigint) $$, 'the invite preview shows the group');
select lives_ok($$ select public.join_group((select invite_code from invite), 'Guest') $$, 'guest joins');
select throws_ok($$ select public.rename_group('Mine now') $$, '42501', null, 'members cannot rename the group');

-- An old invite link stops working once refreshed.
select tests.login((select id from ids where name = 'owner'));
select isnt(public.refresh_invite_code(), (select invite_code from invite), 'the invite code changes');
select tests.login((select id from ids where name = 'other'));
select throws_ok($$ select public.join_group((select invite_code from invite), 'Other') $$, 'P0002', null,
  'the old invite link is dead');

-- The owner must hand over before leaving while others remain.
select tests.login((select id from ids where name = 'owner'));
select throws_ok($$ select public.leave_group() $$, '42501', null, 'owner cannot walk away from members');
select throws_ok($$ select public.transfer_ownership((select id from public.participants where user_id = auth.uid())) $$,
  '22023', null, 'handing ownership to yourself is refused (the group would have no owner)');
select lives_ok($$ select public.transfer_ownership((select id from public.participants where display_name = 'Guest')) $$,
  'ownership handed to Guest');
select lives_ok($$ select public.leave_group() $$, 'former owner leaves');

-- The last member leaving puts the group into the 30-day deletion window; the owner can restore it.
select tests.login((select id from ids where name = 'guest'));
select public.leave_group();
select tests.logout();
select isnt((select deleted_at from public.groups where name = 'Lab 3'), null, 'an empty group is scheduled for deletion');
select tests.login((select id from ids where name = 'guest'));
select throws_ok($$ select public.restore_group() $$, 'P0002', null, 'a member who left cannot restore it');

select * from finish();
rollback;
