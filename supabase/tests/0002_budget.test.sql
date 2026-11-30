begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

-- Fixtures (as postgres): same cast as 0001_core.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000a001', 'wife@example.com', '{"display_name":"Amina"}'),
  ('00000000-0000-0000-0000-00000000a002', 'husband@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000a003', 'viewer@example.com', '{"display_name":"Mother"}'),
  ('00000000-0000-0000-0000-00000000a004', 'stranger@example.com', '{"display_name":"Outsider"}');
insert into households (id, name, owner_id) values
  ('00000000-0000-0000-0000-00000000b001', 'Home', '00000000-0000-0000-0000-00000000a001'),
  ('00000000-0000-0000-0000-00000000b002', 'Other', '00000000-0000-0000-0000-00000000a004');
insert into household_members (household_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', 'partner'),
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a002', 'partner'),
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a003', 'viewer'),
  ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-00000000a004', 'partner');
insert into ledgers (id, kind, household_id) values
  ('00000000-0000-0000-0000-00000000c001', 'household', '00000000-0000-0000-0000-00000000b001');
select set_config('test.wife_ledger', (select id::text from ledgers where owner_id = '00000000-0000-0000-0000-00000000a001'), true);
insert into income_lines (id, ledger_id, month, label, amount, kind) values
  ('00000000-0000-0000-0000-00000000e001', current_setting('test.wife_ledger')::uuid, '2026-11-01', 'Salary', 5000, 'exact');
insert into verdicts (ledger_id, item_key, tier) values (current_setting('test.wife_ledger')::uuid, 'gift', 'want');
insert into plan_items (id, ledger_id, month, name, item_key, quantity, unit_price, tier) values
  ('00000000-0000-0000-0000-00000000d001', '00000000-0000-0000-0000-00000000c001', '2026-11-01', 'Rice', 'rice', 1, 1200, 'necessity');

-- Test helper (rolled back with the transaction): rows affected by a statement, run with the caller's rights.
create function public.rows_affected(stmt text) returns int language plpgsql as $$
declare n int;
begin execute stmt; get diagnostics n = row_count; return n; end $$;
grant execute on function public.rows_affected(text) to authenticated;

-- Wife
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select lives_ok($$insert into plan_items (ledger_id, month, name, item_key, quantity, unit_price, tier)
  values (current_setting('test.wife_ledger')::uuid, '2026-11-01', 'Gift', 'gift', 1, 500, 'want')$$,
  'wife can plan an item in her personal ledger');
select lives_ok($$insert into expenses (ledger_id, spent_on, name, item_key, amount, payment_method, tier)
  values (current_setting('test.wife_ledger')::uuid, '2026-11-02', 'Secret gift', 'gift', 300, 'cash', 'want')$$,
  'wife can record a personal expense');
select throws_ok($$insert into months (ledger_id, month) values (current_setting('test.wife_ledger')::uuid, '2026-11-15')$$,
  '23514', null, 'months rejects a date that is not the first of the month');
select lives_ok($$insert into months (ledger_id, month, saving_goal) values (current_setting('test.wife_ledger')::uuid, '2026-11-01', 1000)$$,
  'months accepts the first of the month');
select throws_ok($$insert into expenses (ledger_id, spent_on, name, item_key, amount, payment_method, tier)
  values (current_setting('test.wife_ledger')::uuid, '2026-11-02', 'Free', 'free', 0, 'cash', 'want')$$,
  '23514', null, 'an expense must be positive');
select lives_ok($$insert into transfers (from_ledger_id, to_ledger_id, amount, transferred_on)
  values (current_setting('test.wife_ledger')::uuid, '00000000-0000-0000-0000-00000000c001', 2000, '2026-11-03')$$,
  'wife can transfer 2000 from personal to household');
select is((select count(*)::int from transfer_view), 2, 'wife sees both sides of her transfer');
reset role;

-- Husband
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select is((select count(*)::int from plan_items where ledger_id = current_setting('test.wife_ledger')::uuid), 0,
  'husband sees none of wife''s personal plan items');
select is((select count(*)::int from expenses where ledger_id = current_setting('test.wife_ledger')::uuid), 0,
  'husband sees none of wife''s personal expenses');
select lives_ok($$insert into expenses (ledger_id, spent_on, name, item_key, amount, payment_method, tier)
  values ('00000000-0000-0000-0000-00000000c001', '2026-11-04', 'Rice', 'rice', 1200, 'bkash', 'necessity')$$,
  'husband can record a household expense');
select is((select count(*)::int from transfer_view), 1, 'husband sees exactly one transfer row');
select results_eq($$select direction, amount, counterpart_name from transfer_view$$,
  $$values ('in'::text, 2000::numeric, 'Amina'::text)$$,
  'it is an inbound 2000 from Amina');
select is((select count(*)::int from transfers), 1, 'husband reads the transfer through the table too');
select throws_ok($$insert into transfers (from_ledger_id, to_ledger_id, amount, transferred_on)
  values (current_setting('test.wife_ledger')::uuid, '00000000-0000-0000-0000-00000000c001', 1, '2026-11-05')$$,
  '42501', null, 'husband cannot transfer out of wife''s personal ledger');
select throws_ok($$insert into expenses (ledger_id, spent_on, name, item_key, amount, payment_method, tier)
  values (current_setting('test.wife_ledger')::uuid, '2026-11-05', 'Sneaky', 'x', 1, 'cash', 'want')$$,
  '42501', null, 'husband cannot write into wife''s personal ledger');
reset role;

-- Husband cannot read, move, change or delete wife's personal data
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select is((select count(*)::int from months where ledger_id = current_setting('test.wife_ledger')::uuid), 0, 'husband sees none of wife''s months');
select is((select count(*)::int from income_lines where ledger_id = current_setting('test.wife_ledger')::uuid), 0, 'husband sees none of wife''s income lines');
select is((select count(*)::int from verdicts where ledger_id = current_setting('test.wife_ledger')::uuid), 0, 'husband sees none of wife''s verdicts');
select throws_ok($$update expenses set ledger_id = current_setting('test.wife_ledger')::uuid where name = 'Rice'$$,
  '42501', null, 'husband cannot move a household expense into wife''s personal ledger');
select is(public.rows_affected($q$update expenses set amount = 1 where ledger_id = current_setting('test.wife_ledger')::uuid$q$), 0,
  'husband updates 0 of wife''s personal expenses');
select is(public.rows_affected($q$delete from expenses where ledger_id = current_setting('test.wife_ledger')::uuid$q$), 0,
  'husband deletes 0 of wife''s personal expenses');
select is(public.rows_affected($q$update plan_items set quantity = 9 where ledger_id = current_setting('test.wife_ledger')::uuid$q$), 0,
  'husband updates 0 of wife''s plan items');
select is(public.rows_affected($q$delete from plan_items where ledger_id = current_setting('test.wife_ledger')::uuid$q$), 0,
  'husband deletes 0 of wife''s plan items');
select is(public.rows_affected($q$delete from transfers$q$), 0, 'husband cannot delete wife''s transfer');
reset role;

-- Wife again: her data is untouched, and she reads what the husband recorded
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select is((select count(*)::int from expenses where name = 'Rice'), 1, 'wife reads the husband''s household expense');
select is((select amount from expenses where name = 'Secret gift'), 300::numeric, 'wife''s personal expense is unchanged');
select is((select quantity from plan_items where name = 'Gift'), 1::numeric, 'wife''s plan item is unchanged');
select is((select count(*)::int from transfers), 1, 'wife''s transfer still exists');
select throws_ok($$insert into expenses (ledger_id, spent_on, name, item_key, amount, payment_method, tier, plan_item_id)
  values (current_setting('test.wife_ledger')::uuid, '2026-11-06', 'Cross', 'rice', 5, 'cash', 'need', '00000000-0000-0000-0000-00000000d001')$$,
  '23503', null, 'an expense cannot link to a plan item of another ledger');
reset role;

-- Viewer
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a003","role":"authenticated"}';
select is((select count(*)::int from expenses), 1, 'viewer reads the household expense');
select throws_ok($$insert into expenses (ledger_id, spent_on, name, item_key, amount, payment_method, tier)
  values ('00000000-0000-0000-0000-00000000c001', '2026-11-05', 'Nope', 'x', 1, 'cash', 'want')$$,
  '42501', null, 'viewer cannot insert an expense');
select is(public.rows_affected($q$update expenses set amount = 99 where name = 'Rice'$q$), 0, 'viewer updates 0 household expenses');
select is(public.rows_affected($q$delete from expenses where name = 'Rice'$q$), 0, 'viewer deletes 0 household expenses');
select throws_ok($$insert into transfers (from_ledger_id, to_ledger_id, amount, transferred_on)
  values ('00000000-0000-0000-0000-00000000c001', current_setting('test.wife_ledger')::uuid, 1, '2026-11-05')$$,
  '42501', null, 'viewer cannot create a transfer');
reset role;

-- Stranger
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a004","role":"authenticated"}';
select is((select count(*)::int from transfer_view), 0, 'stranger sees no transfer rows');
select is((select count(*)::int from transfers) + (select count(*)::int from expenses), 0, 'stranger sees no transfers or expenses');
reset role;

-- A partner may update household expenses
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
update expenses set amount = 1 where ledger_id = '00000000-0000-0000-0000-00000000c001' and name = 'Rice';
select is((select amount from expenses where name = 'Rice'), 1::numeric, 'a partner can update household expenses');
reset role;

-- Entries stay in their ledger: a partner cannot move a household row into their own personal
-- ledger, which they can write (so the update policies alone would let it through).
insert into income_lines (id, ledger_id, month, label, amount, kind) values
  ('00000000-0000-0000-0000-00000000e002', '00000000-0000-0000-0000-00000000c001', '2026-11-01', 'Rent in', 900, 'exact');
insert into verdicts (ledger_id, item_key, tier) values ('00000000-0000-0000-0000-00000000c001', 'rice', 'necessity');
select set_config('test.husband_ledger', (select id::text from ledgers where owner_id = '00000000-0000-0000-0000-00000000a002'), true);
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select throws_ok($$update expenses set ledger_id = current_setting('test.husband_ledger')::uuid
  where ledger_id = '00000000-0000-0000-0000-00000000c001' and name = 'Rice'$$,
  '42501', null, 'a partner cannot move a household expense into their own personal ledger');
select throws_ok($$update plan_items set ledger_id = current_setting('test.husband_ledger')::uuid
  where id = '00000000-0000-0000-0000-00000000d001'$$,
  '42501', null, 'a partner cannot move a household plan item into their own personal ledger');
select throws_ok($$update income_lines set ledger_id = current_setting('test.husband_ledger')::uuid
  where id = '00000000-0000-0000-0000-00000000e002'$$,
  '42501', null, 'a partner cannot move a household income line into their own personal ledger');
select throws_ok($$update verdicts set ledger_id = current_setting('test.husband_ledger')::uuid
  where ledger_id = '00000000-0000-0000-0000-00000000c001' and item_key = 'rice'$$,
  '42501', null, 'a partner cannot move a household verdict into their own personal ledger');
select lives_ok($$insert into verdicts (ledger_id, item_key, tier) values ('00000000-0000-0000-0000-00000000c001', 'rice', 'need')
  on conflict (ledger_id, item_key) do update set ledger_id = excluded.ledger_id, item_key = excluded.item_key, tier = excluded.tier$$,
  'an upsert that names ledger_id without changing it still works');
reset role;

-- ensure_month: copy-forward happens once, only for writers, and never raises for others
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select lives_ok($$select public.ensure_month(current_setting('test.wife_ledger')::uuid, '2026-12-01')$$,
  'ensure_month opens a month');
select results_eq($$select label, amount, kind from income_lines where ledger_id = current_setting('test.wife_ledger')::uuid and month = '2026-12-01'$$,
  $$values ('Salary'::text, 5000::numeric, 'exact'::text)$$, 'the earlier month''s income line is copied');
select is((select saving_goal from months where ledger_id = current_setting('test.wife_ledger')::uuid and month = '2026-12-01'), 1000::numeric,
  'the saving goal is copied');
select lives_ok($$select public.ensure_month(current_setting('test.wife_ledger')::uuid, '2026-12-01')$$, 'a second call is fine');
select is((select count(*)::int from income_lines where ledger_id = current_setting('test.wife_ledger')::uuid and month = '2026-12-01'), 1,
  'a second call copies nothing');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a003","role":"authenticated"}';
select lives_ok($$select public.ensure_month('00000000-0000-0000-0000-00000000c001', '2026-12-01')$$, 'a viewer call raises nothing');
reset role;
select is((select count(*)::int from months where ledger_id = '00000000-0000-0000-0000-00000000c001' and month = '2026-12-01'), 0,
  'a viewer call inserts nothing');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a004","role":"authenticated"}';
select lives_ok($$select public.ensure_month(current_setting('test.wife_ledger')::uuid, '2027-01-01')$$, 'a stranger call raises nothing');
reset role;
select is((select count(*)::int from months where ledger_id = current_setting('test.wife_ledger')::uuid and month = '2027-01-01'), 0,
  'a stranger call inserts nothing');

select * from finish();
rollback;
