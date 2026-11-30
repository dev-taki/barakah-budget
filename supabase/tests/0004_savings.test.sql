begin;
create extension if not exists pgtap with schema extensions;
select plan(61);

-- Fixtures (as postgres): same cast as 0002.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000a001', 'wife@example.com', '{"display_name":"Amina"}'),
  ('00000000-0000-0000-0000-00000000a002', 'husband@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000a003', 'viewer@example.com', '{"display_name":"Mother"}'),
  ('00000000-0000-0000-0000-00000000a004', 'stranger@example.com', '{"display_name":"Outsider"}');
insert into households (id, name, owner_id) values
  ('00000000-0000-0000-0000-00000000b001', 'Home', '00000000-0000-0000-0000-00000000a001');
insert into household_members (household_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', 'partner'),
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a002', 'partner'),
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a003', 'viewer');
insert into ledgers (id, kind, household_id) values
  ('00000000-0000-0000-0000-00000000c001', 'household', '00000000-0000-0000-0000-00000000b001');
select set_config('test.wife_ledger', (select id::text from ledgers where owner_id = '00000000-0000-0000-0000-00000000a001'), true);
select set_config('test.husband_ledger', (select id::text from ledgers where owner_id = '00000000-0000-0000-0000-00000000a002'), true);
select set_config('test.wife_em', (select id::text from savings_sectors where ledger_id = current_setting('test.wife_ledger')::uuid and kind = 'emergency'), true);
select set_config('test.wife_un', (select id::text from savings_sectors where ledger_id = current_setting('test.wife_ledger')::uuid and kind = 'unallocated'), true);
select set_config('test.house_em', (select id::text from savings_sectors where ledger_id = '00000000-0000-0000-0000-00000000c001' and kind = 'emergency'), true);
select set_config('test.house_sa', (select id::text from savings_sectors where ledger_id = '00000000-0000-0000-0000-00000000c001' and kind = 'sadaqah'), true);
select set_config('test.house_un', (select id::text from savings_sectors where ledger_id = '00000000-0000-0000-0000-00000000c001' and kind = 'unallocated'), true);

-- Seeding: every ledger, however it was created, gets the five default sectors.
select is((select count(*)::int from savings_sectors where ledger_id = current_setting('test.wife_ledger')::uuid), 5,
  'a new personal ledger has 5 sectors');
select is((select count(*)::int from savings_sectors where ledger_id = '00000000-0000-0000-0000-00000000c001'), 5,
  'a household ledger has 5 sectors');
select results_eq($$select kind, name, split_percent from savings_sectors
    where ledger_id = current_setting('test.wife_ledger')::uuid order by sort$$,
  $$values ('emergency'::text, 'জরুরি তহবিল'::text, 40::numeric), ('sadaqah', 'সদকা', 10), ('investment', 'হালাল বিনিয়োগ', 30),
    ('goal', 'লক্ষ্য', 20), ('unallocated', 'অবণ্টিত', null)$$,
  'the defaults are the five named sectors with suggested percents');

-- Wife's own deposits and a withdrawal, plus one on the household ledger.
insert into sector_entries (sector_id, month, amount, note, created_by) values
  (current_setting('test.wife_em')::uuid, '2026-10-01', 100, null, '00000000-0000-0000-0000-00000000a001'),
  (current_setting('test.wife_em')::uuid, '2026-11-01', -30, 'medical', '00000000-0000-0000-0000-00000000a001'),
  (current_setting('test.house_em')::uuid, '2026-10-01', 500, null, '00000000-0000-0000-0000-00000000a001');
create function public.rows_affected(stmt text) returns int language plpgsql as $$
declare n int;
begin execute stmt; get diagnostics n = row_count; return n; end $$;
grant execute on function public.rows_affected(text) to authenticated;

-- Wife
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select is((select count(*)::int from sector_entries where sector_id = current_setting('test.wife_em')::uuid), 2,
  'wife reads her personal entries');
select is((select balance from sector_balances where sector_id = current_setting('test.wife_em')::uuid), 70::numeric,
  'the balance is deposits minus withdrawals');
select is((select balance from sector_balances where sector_id = current_setting('test.wife_un')::uuid), 0::numeric,
  'a sector with no entries has a zero balance');
select lives_ok($$insert into sector_entries (sector_id, month, amount) values (current_setting('test.wife_em')::uuid, '2026-11-01', 5)$$,
  'wife records a deposit (created_by defaults to her)');
select throws_ok($$insert into sector_entries (sector_id, month, amount) values (current_setting('test.wife_em')::uuid, '2026-11-01', 0)$$,
  '23514', null, 'an entry cannot be zero');
select throws_ok($$insert into sector_entries (sector_id, month, amount) values (current_setting('test.wife_em')::uuid, '2026-11-15', 5)$$,
  '23514', null, 'an entry month must be the first of the month');
select throws_ok($$insert into sector_entries (sector_id, month, amount, created_by)
  values (current_setting('test.wife_em')::uuid, '2026-11-01', 5, '00000000-0000-0000-0000-00000000a002')$$,
  '42501', null, 'an entry cannot be attributed to someone else');
select throws_ok($$update sector_entries set created_by = '00000000-0000-0000-0000-00000000a002' where note = 'medical'$$,
  '42501', null, 'created_by on an entry cannot be changed');
select throws_ok($$update sector_entries set sector_id = current_setting('test.house_em')::uuid where note = 'medical'$$,
  '42501', null, 'an entry cannot be moved to another sector');
select lives_ok($$update sector_entries set note = 'doctor' where note = 'medical'$$, 'an entry''s note can be corrected');
select lives_ok($$update savings_sectors set name = 'আপদকালীন', target_amount = 60000
  where id = current_setting('test.wife_em')::uuid$$, 'a sector can be renamed and targeted');
select throws_ok($$update savings_sectors set split_percent = 45 where id = current_setting('test.wife_em')::uuid$$,
  '42501', null, 'a split cannot be written directly, only through set_sector_splits');
select throws_ok($$insert into savings_sectors (ledger_id, name, kind, split_percent) values (current_setting('test.wife_ledger')::uuid, 'Sneaky', 'custom', 90)$$,
  '42501', null, 'a new sector cannot carry a split');
select lives_ok(format($$select public.set_sector_splits(current_setting('test.wife_ledger')::uuid,
  '[{"sector_id":"%s","percent":30},{"sector_id":"%s","amount":3000}]'::jsonb)$$, current_setting('test.wife_em'),
  (select id from savings_sectors where ledger_id = current_setting('test.wife_ledger')::uuid and kind = 'goal')),
  'a partner sets a percent and a fixed amount');
select is((select split_amount from savings_sectors where kind = 'goal' and ledger_id = current_setting('test.wife_ledger')::uuid), 3000::numeric,
  'the fixed amount is stored');
select throws_ok(format($$select public.set_sector_splits(current_setting('test.wife_ledger')::uuid,
  '[{"sector_id":"%s","percent":71}]'::jsonb)$$, current_setting('test.wife_em')),
  '22023', null, 'percents summing above 100 are refused (30 in em -> 71 + 10 + 30 = 111)');
select is((select split_percent from savings_sectors where id = current_setting('test.wife_em')::uuid), 30::numeric,
  'and the refused call changed nothing');
select throws_ok(format($$select public.set_sector_splits(current_setting('test.wife_ledger')::uuid,
  '[{"sector_id":"%s","percent":10,"amount":5}]'::jsonb)$$, current_setting('test.wife_em')),
  '22023', null, 'a sector cannot have both a percent and an amount');
select throws_ok(format($$select public.set_sector_splits(current_setting('test.wife_ledger')::uuid,
  '[{"sector_id":"%s","percent":1}]'::jsonb)$$, current_setting('test.house_em')),
  '42501', null, 'another ledger''s sector is refused');
select throws_ok($$update savings_sectors set ledger_id = '00000000-0000-0000-0000-00000000c001'
  where id = current_setting('test.wife_em')::uuid$$, '42501', null, 'a sector cannot be moved to another ledger');
select lives_ok($$insert into savings_sectors (ledger_id, name, kind, sort) values (current_setting('test.wife_ledger')::uuid, 'Hajj', 'custom', 9)$$,
  'wife adds a custom sector');
select throws_ok($$insert into savings_sectors (ledger_id, name, kind) values (current_setting('test.wife_ledger')::uuid, 'Another', 'unallocated')$$,
  '42501', null, 'a client cannot add a second unallocated sector');
select lives_ok($$insert into savings_sectors (ledger_id, name, kind, sort) values (current_setting('test.wife_ledger')::uuid, 'পরিবার', 'family', 6)$$,
  'wife adds the Sunnah template''s family sector, marked by its kind');
select throws_ok($$insert into savings_sectors (ledger_id, name, kind, sort) values (current_setting('test.wife_ledger')::uuid, 'Family', 'family', 7)$$,
  '23505', null, 'a ledger has at most one family sector');
select is(public.rows_affected($$delete from savings_sectors where name = 'Hajj'$$), 1, 'an empty custom sector can be deleted');
select is(public.rows_affected($$delete from savings_sectors where kind = 'unallocated'$$), 0, 'the unallocated sector cannot be deleted');
select is(public.rows_affected($$delete from savings_sectors where kind = 'emergency'$$), 0, 'a sector holding money cannot be deleted');
reset role;

-- Husband: the privacy rule. Ids were resolved as postgres above.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select is((select count(*)::int from sector_entries where sector_id = current_setting('test.wife_em')::uuid), 0,
  'husband cannot read wife''s personal sector entries');
select is((select count(*)::int from savings_sectors where ledger_id = current_setting('test.wife_ledger')::uuid), 0,
  'husband cannot read wife''s personal sectors');
select is((select count(*)::int from sector_balances where ledger_id = current_setting('test.wife_ledger')::uuid), 0,
  'husband cannot read wife''s personal balances');
select throws_ok($$insert into sector_entries (sector_id, month, amount) values (current_setting('test.wife_em')::uuid, '2026-11-01', 5)$$,
  '42501', null, 'husband cannot write into wife''s sector');
select is((select count(*)::int from sector_entries where sector_id = current_setting('test.house_em')::uuid), 1,
  'husband reads the household entries');
select lives_ok($$insert into sector_entries (sector_id, month, amount, note) values (current_setting('test.house_em')::uuid, '2026-11-01', -50, 'repair')$$,
  'husband records a household withdrawal');
select throws_ok($$select public.close_month(current_setting('test.wife_ledger')::uuid, '2026-10-01', '[]'::jsonb)$$,
  '42501', null, 'husband cannot close wife''s personal month');
select throws_ok(format($$select public.set_sector_splits(current_setting('test.wife_ledger')::uuid,
  '[{"sector_id":"%s","percent":1}]'::jsonb)$$, current_setting('test.wife_em')),
  '42501', null, 'husband cannot change wife''s split');
reset role;
select is((select count(*)::int from month_closes where ledger_id = current_setting('test.wife_ledger')::uuid), 0,
  'and no close row was written');

-- Viewer: reads, never writes.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a003","role":"authenticated"}';
select is((select count(*)::int from sector_entries where sector_id = current_setting('test.house_em')::uuid), 2,
  'a viewer reads household entries');
select throws_ok($$insert into sector_entries (sector_id, month, amount) values (current_setting('test.house_em')::uuid, '2026-11-01', 5)$$,
  '42501', null, 'a viewer cannot record an entry');
select throws_ok($$select public.close_month('00000000-0000-0000-0000-00000000c001', '2026-10-01', '[]'::jsonb)$$,
  '42501', null, 'a viewer cannot close a month');
select throws_ok(format($$select public.set_sector_splits('00000000-0000-0000-0000-00000000c001',
  '[{"sector_id":"%s","percent":1}]'::jsonb)$$, current_setting('test.house_em')),
  '42501', null, 'a viewer cannot change the split');
reset role;

-- Stranger sees nothing.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a004","role":"authenticated"}';
select is((select count(*)::int from savings_sectors where ledger_id = '00000000-0000-0000-0000-00000000c001'), 0,
  'a stranger sees no household sectors');
reset role;

-- close_month
set local role anon;
select throws_ok($$select public.close_month('00000000-0000-0000-0000-00000000c001', '2026-10-01', '[]'::jsonb)$$,
  '42501', null, 'anon cannot call close_month');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select throws_ok(format($$select public.close_month('00000000-0000-0000-0000-00000000c001', '2026-10-01',
  '[{"sector_id":"%s","amount":10},{"sector_id":"%s","amount":5}]'::jsonb)$$, current_setting('test.house_em'), current_setting('test.wife_em')),
  '42501', null, 'an entry for another ledger''s sector is refused');
select throws_ok($$select public.close_month('00000000-0000-0000-0000-00000000c001', '2026-10-15', '[]'::jsonb)$$,
  '22023', null, 'the month must be the first of a month');
select throws_ok($$select public.close_month('00000000-0000-0000-0000-00000000c001', '2999-01-01', '[]'::jsonb)$$,
  '22023', null, 'a future month cannot be closed');
select throws_ok($$select public.close_month('00000000-0000-0000-0000-00000000c001', date_trunc('month', now() at time zone 'Asia/Dhaka')::date, '[]'::jsonb)$$,
  '22023', null, 'the current month (Dhaka clock) cannot be closed');
select throws_ok(format($$select public.close_month('00000000-0000-0000-0000-00000000c001', '2026-10-01',
  '[{"sector_id":"%s","amount":0}]'::jsonb)$$, current_setting('test.house_em')),
  '22023', null, 'a zero entry is refused');
select lives_ok(format($$select public.close_month('00000000-0000-0000-0000-00000000c001', '2026-10-01',
  '[{"sector_id":"%s","amount":400},{"sector_id":"%s","amount":100,"note":"split"},{"sector_id":"%s","amount":1.5}]'::jsonb)$$,
  current_setting('test.house_em'), current_setting('test.house_sa'), current_setting('test.house_un')),
  'a partner closes a month');
select is((select balance from sector_balances where sector_id = current_setting('test.house_em')::uuid), 850::numeric,
  'the close entries joined the running balance');
select is((select created_by from sector_entries where note = 'split'), '00000000-0000-0000-0000-00000000a002'::uuid,
  'close entries are attributed to the closer');
select throws_ok(format($$select public.close_month('00000000-0000-0000-0000-00000000c001', '2026-10-01',
  '[{"sector_id":"%s","amount":9}]'::jsonb)$$, current_setting('test.house_em')),
  '23505', null, 'a month closes only once');
reset role;
select is((select count(*)::int from sector_entries where sector_id = current_setting('test.house_em')::uuid), 3,
  'the refused second close and the refused foreign-sector close left no entries behind');
select is((select count(*)::int from month_closes where ledger_id = '00000000-0000-0000-0000-00000000c001'), 1,
  'exactly one close row exists');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select throws_ok($$insert into month_closes (ledger_id, month) values ('00000000-0000-0000-0000-00000000c001', '2026-09-01')$$,
  '42501', null, 'a client cannot insert a close row directly');
reset role;

-- The bound is the caller's own clock: 2026-11-30 18:30 UTC is already 1 Dec, 00:30 in Dhaka.
select ok(public.month_has_ended('2026-11-01', 'Asia/Dhaka', '2026-11-30 18:30+00'),
  'a month that ended 30 minutes ago in Dhaka (not yet in UTC) has ended for a Dhaka user');
select ok(not public.month_has_ended('2026-11-01', 'UTC', '2026-11-30 18:30+00'),
  'the same instant has not ended the month on the UTC clock');
select ok(not public.month_has_ended('2026-12-01', 'Asia/Dhaka', '2026-11-30 18:30+00'),
  'the Dhaka current month has not ended');
select ok(public.month_has_ended('2026-10-01', 'Asia/Dhaka', '2026-11-30 18:30+00'), 'an older month has ended');

select * from finish();
rollback;
