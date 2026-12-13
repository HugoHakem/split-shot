-- Groups without a pot: members pay each other back, and only what the one
-- receiving it confirms is settled. Starting a pot, and retiring it once empty.

begin;
select plan(37);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values
  ('alice', tests.create_user('alice@example.org')),
  ('bob', tests.create_user(null, true));

select tests.login((select id from ids where name = 'alice'));
select public.create_group('Flat', 'Alice', 'GBP', false);
select results_eq($$ select has_pot, treasurer_id is null from public.groups $$,
  $$ values (false, true) $$, 'a group can start without a pot, and nobody keeps one');
create temp table invite as select invite_code from public.groups;
grant all on invite to authenticated;

select throws_ok($$ select public.request_top_up(500) $$, '22023', null, 'no pot to top up');
select throws_ok($$ select public.add_supply('beans', 'Pot bag', 250, 1200) $$, '22023', null,
  'nothing can be bought from a pot that isn''t there');
insert into ids select 'bag', public.add_supply('beans', 'House', 250, 1200, false);
insert into ids select 'alice_p', id from public.participants where display_name = 'Alice';
select public.log_coffee(1);

select tests.login((select id from ids where name = 'bob'));
select public.join_group((select invite_code from invite), 'Bob');
insert into ids select 'bob_p', id from public.participants where display_name = 'Bob';
select public.log_coffee(2);

select tests.login((select id from ids where name = 'alice'));
select public.finish_supply((select id from ids where name = 'bag'));

-- Alice bought the bag (12.00); Bob drank two thirds of it.
create temp view balance_of as
  select p.display_name as name, b.settled_cents as cents
  from public.get_balances() b join public.participants p on p.id = b.participant_id where p.kind = 'member';
grant select on balance_of to authenticated;
select results_eq($$ select cents from balance_of order by name $$, $$ values (800::bigint), (-800::bigint) $$,
  'Alice is owed what Bob drank');
select public.add_supply('beans', 'Next', 250, 1000, false);
select is((select settled_cents from public.get_balances() b join public.participants p on p.id = b.participant_id
           where p.display_name = 'Alice'), 800::bigint, 'an open bag isn''t settled yet: its buyer isn''t owed it');

-- Bob pays Alice back: it waits until Alice confirms.
select tests.login((select id from ids where name = 'bob'));
select throws_ok($$ select public.record_payment((select id from ids where name = 'bob_p'), 800) $$,
  'P0002', null, 'nobody pays themselves');
insert into ids select 'pay', public.record_payment((select id from ids where name = 'alice_p'), 800);
select is((select cents from balance_of where name = 'Bob'), -800::bigint, 'a waiting payment settles nothing yet');
select throws_ok($$ select public.decide_payment((select id from ids where name = 'pay'), 800) $$,
  'P0002', null, 'the payer can''t confirm their own payment');
select throws_ok($$ select public.reverse_entry((select id from ids where name = 'pay')) $$,
  'P0002', null, 'a waiting payment can''t be reversed');

-- Alice received 7.00, not 8.00: only that is settled.
select tests.login((select id from ids where name = 'alice'));
select throws_ok($$ select public.decide_payment((select id from ids where name = 'pay'), 0) $$,
  '22023', null, 'a received amount is more than nothing');
select lives_ok($$ select public.decide_payment((select id from ids where name = 'pay'), 700) $$,
  'Alice confirms the amount that arrived');
select results_eq($$ select cents from balance_of order by name $$, $$ values (100::bigint), (-100::bigint) $$,
  'only what was confirmed is settled');

select tests.login((select id from ids where name = 'bob'));
select throws_ok($$ select public.reverse_entry((select id from ids where name = 'pay')) $$,
  '42501', null, 'only whoever received a payment (or the owner) reverses it');

-- Cancelled, or never arrived.
insert into ids select 'pay2', public.record_payment((select id from ids where name = 'alice_p'), 100);
select lives_ok($$ select public.cancel_payment((select id from ids where name = 'pay2')) $$,
  'the payer cancels a waiting payment');
insert into ids select 'pay3', public.record_payment((select id from ids where name = 'alice_p'), 100);
select tests.login((select id from ids where name = 'alice'));
select public.decide_payment((select id from ids where name = 'pay3'));
select is((select status from public.entries where id = (select id from ids where name = 'pay3')), 'rejected',
  'without an amount, the payment never came');
select is((select cents from balance_of where name = 'Bob'), -100::bigint, 'and settles nothing');

-- Members' own PayPal, to be paid directly.
select throws_ok($$ select public.set_my_paypal('not a handle!') $$, '22023', null, 'a PayPal.me username only');
select public.set_my_paypal('alice.c');
select is((select paypal_handle from public.participants where display_name = 'Alice'), 'alice.c',
  'Alice can be paid by PayPal');

-- Bob starts a pot and keeps it; balances carry over.
select tests.login((select id from ids where name = 'bob'));
select lives_ok($$ select public.start_pot() $$, 'any member starts a pot');
select results_eq($$ select has_pot, treasurer_id = (select id from ids where name = 'bob_p') from public.groups $$,
  $$ values (true, true) $$, 'and keeps it');
select throws_ok($$ select public.start_pot() $$, '22023', null, 'one pot at a time');
select throws_ok($$ select public.record_payment((select id from ids where name = 'alice_p'), 100) $$,
  '22023', null, 'with a pot, people top it up instead');

-- Retiring: only the keeper, and only once the pot is empty.
select tests.login((select id from ids where name = 'alice'));
insert into ids select 'top_up', public.request_top_up(500);
select throws_ok($$ select public.retire_pot() $$, '42501', null, 'only the keeper retires the pot');
select tests.login((select id from ids where name = 'bob'));
select throws_ok($$ select public.retire_pot() $$, '22023', null, 'not while a top-up waits');
select public.decide_top_up((select id from ids where name = 'top_up'), true, 400);
select is((select amount_cents from public.entries where id = (select id from ids where name = 'top_up')), 400,
  'a top-up is confirmed at the amount that arrived');
select throws_ok($$ select public.retire_pot() $$, '22023', null, 'not while it holds money');
-- Giving the money back: it waits until Alice confirms it, with what arrived.
insert into ids select 'back', public.pay_back_member((select id from ids where name = 'alice_p'), 400);
select is((select status from public.entries where id = (select id from ids where name = 'back')), 'pending',
  'a pay-back waits for whoever it is for');
select is((select cash_cents from public.get_pot_status()), 400::bigint, 'and the pot still holds it meanwhile');
select throws_ok($$ select public.pay_back_member((select id from ids where name = 'alice_p'), 100) $$,
  '22023', null, 'one pay-back waiting per member');
select throws_ok($$ select public.retire_pot() $$, '22023', null, 'not while a pay-back waits');
select throws_ok($$ select public.decide_payment((select id from ids where name = 'back'), 400) $$,
  'P0002', null, 'the keeper cannot confirm it for her');
select public.cancel_pay_back((select id from ids where name = 'back'));
insert into ids select 'back2', public.pay_back_member((select id from ids where name = 'alice_p'), 400);
select tests.login((select id from ids where name = 'alice'));
select throws_ok($$ select public.cancel_pay_back((select id from ids where name = 'back2')) $$,
  '42501', null, 'only the keeper cancels a pay-back');
select public.decide_payment((select id from ids where name = 'back2'));
select is((select status from public.entries where id = (select id from ids where name = 'back2')), 'rejected',
  'she can say it never came');
select tests.login((select id from ids where name = 'bob'));
insert into ids select 'back3', public.pay_back_member((select id from ids where name = 'alice_p'), 400);
select tests.login((select id from ids where name = 'alice'));
select throws_ok($$ select public.decide_payment((select id from ids where name = 'back3'), 500) $$,
  '22023', null, 'a pay-back counts at most what was sent');
select public.decide_payment((select id from ids where name = 'back3'), 400);
select tests.login((select id from ids where name = 'bob'));
select is((select cash_cents from public.get_pot_status()), 0::bigint, 'once confirmed, the pot is empty');
select lives_ok($$ select public.retire_pot() $$, 'once empty, the keeper retires it');
select results_eq($$ select has_pot, treasurer_id is null from public.groups $$,
  $$ values (false, true) $$, 'and members pay each other back again');

select * from finish();
rollback;
