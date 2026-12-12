-- Currency (chosen at creation, changeable until money is recorded) and taking
-- over from an owner who has been away for 30 days.

begin;
select plan(16);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('owner', tests.create_user('owner@example.org')),
  ('ana', tests.create_user(null, true)),
  ('ben', tests.create_user(null, true));

-- Currency.
select tests.login((select id from ids where name = 'owner'));
select throws_ok($$ select public.create_group('Office', 'Owner', 'JPY') $$, '22023', null,
  'a currency without cents is refused');
select lives_ok($$ select public.create_group('Office', 'Owner', 'eur') $$, 'a group starts in euros');
select is((select currency from public.groups), 'EUR', 'the currency is stored in capitals');

create temp table invite as select invite_code from public.groups;
grant all on invite to authenticated;
select tests.login((select id from ids where name = 'ana'));
select public.join_group((select invite_code from invite), 'Ana');
select throws_ok($$ select public.set_currency('USD') $$, '42501', null, 'members cannot change the currency');

select tests.login((select id from ids where name = 'owner'));
select lives_ok($$ select public.set_currency('USD') $$, 'the owner changes it before any money');
select is((select currency from public.groups), 'USD', 'the new currency is stored');

select tests.login((select id from ids where name = 'ana'));
select public.request_top_up(500);
select tests.login((select id from ids where name = 'owner'));
select throws_ok($$ select public.set_currency('GBP') $$, '42501', null, 'the currency is fixed once money is recorded');

-- An owner who is around can't be replaced.
select tests.login((select id from ids where name = 'ben'));
select public.join_group((select invite_code from invite), 'Ben');
select is(public.ownership_claim(), null, 'nobody can take over while the owner is around');
select throws_ok($$ select public.claim_ownership() $$, '42501', null, 'claiming early is refused');

-- The owner, who also runs the pot, has been away 31 days: any member may take over.
select tests.logout();
insert into internal.last_seen (participant_id, seen_on)
select id, current_date - 31 from public.participants where user_id = (select id from ids where name = 'owner');
select tests.login((select id from ids where name = 'ben'));
select is(public.ownership_claim(), 31, 'with the owner running the pot, any member may take over');

-- Once someone else runs the pot, only they may.
select tests.logout();
update public.groups g set treasurer_id = p.id
from public.participants p
where p.user_id = (select id from ids where name = 'ana') and g.id = p.group_id;
select tests.login((select id from ids where name = 'ben'));
select is(public.ownership_claim(), null, 'another member cannot, once someone else runs the pot');
select tests.login((select id from ids where name = 'ana'));
select is(public.ownership_claim(), 31, 'whoever runs the pot can');
select lives_ok($$ select public.claim_ownership() $$, 'Ana takes over');
select results_eq(
  $$ select display_name, role from public.participants where kind = 'member' order by display_name $$,
  $$ values ('Ana'::text, 'owner'::text), ('Ben', 'member'), ('Owner', 'member') $$,
  'Ana is the owner; the former owner stays as a member');

-- Opening the app counts as being around (once a day).
select tests.login((select id from ids where name = 'owner'));
select lives_ok($$ select public.mark_seen() $$, 'marking oneself seen works');
select tests.logout();
select is((select seen_on from internal.last_seen ls join public.participants p on p.id = ls.participant_id
           where p.display_name = 'Owner'), current_date, 'the day is updated');

select * from finish();
rollback;
