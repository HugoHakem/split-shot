-- The pot screen: payment settings, top-ups and handing over the pot.

begin;
select plan(9);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('alice', tests.create_user('alice@example.org')),
  ('bob', tests.create_user(null, true));

select tests.login((select id from ids where name = 'alice'));
select public.create_group('Lab', 'Alice');
create temp table invite as select invite_code from public.groups;
grant all on invite to authenticated;

select tests.login((select id from ids where name = 'bob'));
select public.join_group((select invite_code from invite), 'Bob');
insert into ids select 'bob_p', id from public.participants where display_name = 'Bob';

-- No PayPal set up yet: a top-up is recorded as "other".
select public.request_top_up(500, null);
select is((select method from public.entries where kind = 'top_up'), 'other',
  'without a PayPal username a top-up is not labelled PayPal');

select throws_ok($$ select public.update_pot_settings('paypal', 'bob', null) $$,
  '42501', null, 'only the treasurer changes how people pay');

select tests.login((select id from ids where name = 'alice'));
select throws_ok($$ select public.update_pot_settings('paypal', '', null) $$,
  '22023', null, 'PayPal needs a username');
select public.update_pot_settings('paypal', 'alicecoffee', 'Friends and family please');

select tests.login((select id from ids where name = 'bob'));
select public.request_top_up(1000, null);
select is((select method from public.entries where kind = 'top_up' and amount_cents = 1000), 'paypal',
  'with a PayPal username a top-up is labelled PayPal');

-- Three top-ups waiting is the most: a fourth waits until one is decided or cancelled.
select public.request_top_up(200, null);
select throws_ok($$ select public.request_top_up(300, null) $$, '22023', null, 'a fourth pending top-up is refused');
select public.cancel_top_up((select id from public.entries where kind = 'top_up' and amount_cents = 200));
select lives_ok($$ select public.request_top_up(300, null) $$, 'after cancelling one, another can be requested');

-- Alice hands the pot to Bob: her PayPal must not stay on the pot.
select tests.login((select id from ids where name = 'alice'));
select public.set_treasurer((select id from ids where name = 'bob_p'));
select results_eq(
  $$ select treasurer_id, paypal_handle, pot_instructions from public.groups $$,
  $$ select (select id from ids where name = 'bob_p'), null::text, null::text $$,
  'handing over clears the old treasurer''s PayPal and instructions');

select tests.login((select id from ids where name = 'bob'));
select lives_ok($$ select public.update_pot_settings('other', '', 'Cash in the tin') $$,
  'the new treasurer sets up how to pay them');

-- Handing over to the current treasurer changes nothing.
select public.set_treasurer((select id from ids where name = 'bob_p'));
select is((select pot_instructions from public.groups), 'Cash in the tin',
  'handing the pot to whoever already runs it keeps the settings');

select * from finish();
rollback;
