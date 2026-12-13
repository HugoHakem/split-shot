-- The full money story of one bag, with exact numbers:
-- top-ups, a pot-bought bag, shots, a member leaving mid-bag, the bag being
-- finished, and the pot paying the leaver back.
--
-- Bag: £18.50, 250 g, 8 g per single shot → 31 expected units → ~59.68p per unit.

begin;
select plan(29);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

insert into ids values
  ('alice', tests.create_user('alice@lab.test')),
  ('bob', tests.create_user(null, true)),
  ('carol', tests.create_user(null, true));

-- Alice creates the group and becomes owner and treasurer.
select tests.login((select id from ids where name = 'alice'));
insert into ids select 'group', public.create_group('Lab 3', 'Alice');
select is((select grams_per_unit from public.groups), 9.0, 'a new group counts 9 g a single shot, 18 g a double');

-- The amounts below are worked out for 8 g single shots (new groups count 9 g).
select tests.logout();
update public.groups set grams_per_unit = 8;
select tests.login((select id from ids where name = 'alice'));
insert into ids select 'alice_p', id from public.participants where display_name = 'Alice';
insert into ids select 'pot', id from public.participants where kind = 'pot';
insert into ids select 'code', null;
create temp table invite as select invite_code from public.groups;
grant all on invite to authenticated;

-- Bob and Carol join through the invite link (anonymous accounts).
select tests.login((select id from ids where name = 'bob'));
select is(public.join_group((select invite_code from invite), 'Bob'), (select id from ids where name = 'group'), 'Bob joins');
insert into ids select 'bob_p', id from public.participants where display_name = 'Bob';
select tests.login((select id from ids where name = 'carol'));
select is(public.join_group((select invite_code from invite), 'Carol'), (select id from ids where name = 'group'), 'Carol joins');
insert into ids select 'carol_p', id from public.participants where display_name = 'Carol';

-- Top-ups are pending until the treasurer confirms.
select tests.login((select id from ids where name = 'bob'));
insert into ids select 'bob_top_up', public.request_top_up(1000);
select is((select credit_cents from public.get_balances() where display_name = 'Bob'), 0::bigint,
  'a pending top-up does not count yet');
select throws_ok($$ select public.decide_top_up((select id from ids where name = 'bob_top_up'), true) $$,
  '42501', null, 'a member cannot confirm their own top-up');

select tests.login((select id from ids where name = 'carol'));
insert into ids select 'carol_top_up', public.request_top_up(1000);

select tests.login((select id from ids where name = 'alice'));
select is((select pending_count from public.get_pot_status()), 2::bigint, 'the treasurer sees two pending top-ups');
select lives_ok($$ select public.decide_top_up((select id from ids where name = 'bob_top_up'), true) $$, 'treasurer confirms Bob');
select lives_ok($$ select public.decide_top_up((select id from ids where name = 'carol_top_up'), true) $$, 'treasurer confirms Carol');
select is((select cash_cents from public.get_pot_status()), 2000::bigint, 'the pot holds £20');

-- Alice buys a bag with pot money.
insert into ids select 'bag', public.add_supply('beans', 'Gichathaini', 250, 1850, true, 'Square Mile', 'Kenya');
select is((select cash_cents from public.get_pot_status()), 150::bigint, 'buying the bag spends £18.50 of the pot');

-- Shots: Bob two doubles, Carol one double, Alice one single.
select tests.login((select id from ids where name = 'bob'));
select public.log_coffee(2);
select public.log_coffee(2);
select throws_ok($$ select public.add_supply('beans', 'Mine', 250, 1000, true) $$, '42501', null,
  'only the treasurer can spend pot money');
select tests.login((select id from ids where name = 'carol'));
select public.log_coffee(2);
select tests.login((select id from ids where name = 'alice'));
select public.log_coffee(1);

select tests.login((select id from ids where name = 'bob'));
select results_eq(
  $$ select open_units, estimate_cents, credit_cents from public.get_balances() where display_name = 'Bob' $$,
  $$ values (4::bigint, 239::bigint, 761::bigint) $$,
  'Bob: 4 units ≈ £2.39 so far, £7.61 credit left');

-- Carol leaves mid-bag: her share is frozen at the estimate (2 units ≈ £1.19).
select tests.login((select id from ids where name = 'carol'));
select lives_ok($$ select public.leave_group() $$, 'Carol leaves');
select throws_ok($$ select public.log_coffee(1) $$, 'P0002', null, 'a leaver cannot log shots');

select tests.login((select id from ids where name = 'alice'));
select results_eq(
  $$ select balance_cents, estimate_cents, active from public.get_balances() where display_name = 'Carol' $$,
  $$ values (881::bigint, 0::bigint, false) $$,
  'Carol is charged her frozen £1.19 at once');

-- The bag is finished: the rest (£18.50 − £1.19 = £17.31) is split 4:1 between Bob and Alice.
select lives_ok($$ select public.finish_supply((select id from ids where name = 'bag')) $$, 'bag finished');
select results_eq(
  $$ select display_name, consumed_cents, balance_cents from public.get_balances() order by display_name $$,
  $$ values ('Alice'::text, 346::bigint, -346::bigint),
            ('Bob', 1385::bigint, -385::bigint),
            ('Carol', 119::bigint, 881::bigint),
            ('Pot', 2000::bigint, -150::bigint) $$,
  'exact split: largest remainder gives the extra penny to Bob');
select is((select sum(balance_cents) from public.get_balances()), 0::numeric, 'the ledger always sums to zero');
select is((select sum(consumed_cents) from public.get_balances() where kind = 'member'), 1850::numeric,
  'members consumed exactly the bag price');

-- Carol is owed £8.81 but the pot holds £1.50: it never pays out more than it holds.
select throws_ok($$ select public.pay_back_member((select id from ids where name = 'carol_p'), 881) $$,
  '22023', null, 'the pot cannot go below zero');
-- Alice fronts the rest as her own top-up, then the pot pays Carol (at once: she has left).
insert into ids select 'alice_top_up', public.request_top_up(731);
select public.decide_top_up((select id from ids where name = 'alice_top_up'), true);
insert into ids select 'refund', public.pay_back_member((select id from ids where name = 'carol_p'), 881, 'Leaving credit');
select is((select balance_cents from public.get_balances() where display_name = 'Carol'), 0::bigint, 'Carol is settled');
select is((select cash_cents from public.get_pot_status()), 0::bigint, 'the pot is empty, not short');
select is((select balance_cents from public.get_balances() where display_name = 'Alice'), 385::bigint,
  'Alice is owed what she fronted, less what she drank');

-- A mistaken refund can be reversed.
select lives_ok($$ select public.reverse_entry((select id from ids where name = 'refund'), 'wrong amount') $$, 'refund reversed');
select is((select balance_cents from public.get_balances() where display_name = 'Carol'), 881::bigint, 'reversal restores the balance');

-- Same-day undo voids the latest shot; it no longer counts once undone.
select tests.login((select id from ids where name = 'bob'));
select throws_ok($$ select public.undo_last_log() $$, 'P0002', null, 'no undo on a finished bag');

-- Someone outside the group sees nothing.
select tests.logout();
insert into ids values ('dave', tests.create_user('dave@else.test'));
select tests.login((select id from ids where name = 'dave'));
select is((select count(*) from public.entries), 0::bigint, 'an outsider cannot read the ledger');
select throws_ok($$ select * from public.get_balances() $$, 'P0002', null, 'an outsider has no balances');

-- Every cent is shared out: £1.65 split 5:2:5:1 gives 64 + 25 + 63 + 13 (largest remainders get the spare cents).
select tests.logout();
with e as (
  insert into public.entries (group_id, kind, paid_by, amount_cents, created_by)
  values ((select id from ids where name = 'group'), 'supply', (select id from ids where name = 'pot'), 165,
          (select id from ids where name = 'alice_p'))
  returning id
), s as (
  insert into public.entry_shares (entry_id, participant_id, shares)
  select e.id, x.participant, x.shares from e, (values
    ((select id from ids where name = 'alice_p'), 5), ((select id from ids where name = 'bob_p'), 2),
    ((select id from ids where name = 'carol_p'), 5), ((select id from ids where name = 'pot'), 1)) x(participant, shares)
  returning entry_id
)
insert into ids select 'split', entry_id from s limit 1;
select results_eq(
  $$ select cents from internal.allocations((select id from ids where name = 'group'))
     where entry_id = (select id from ids where name = 'split') order by cents desc $$,
  $$ values (64::bigint), (63::bigint), (25::bigint), (13::bigint) $$,
  'a split shares out every cent, the spare ones to the largest remainders');

select * from finish();
rollback;
