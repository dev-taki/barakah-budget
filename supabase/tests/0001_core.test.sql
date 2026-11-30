begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Fixtures (as the postgres superuser; the auth.users trigger creates profiles and personal ledgers).
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000a001', 'wife@example.com', '{"display_name":"Amina"}'),
  ('00000000-0000-0000-0000-00000000a002', 'husband@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000a003', 'viewer@example.com', '{"display_name":"Mother"}'),
  ('00000000-0000-0000-0000-00000000a004', 'stranger@example.com', '{"display_name":"Outsider"}'),
  ('00000000-0000-0000-0000-00000000a005', 'g@example.com', '{"full_name":"Rahim Uddin","name":"ignored"}'),
  ('00000000-0000-0000-0000-00000000a006', null, '{}');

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
insert into household_invites (household_id, role, token, expires_at) values
  ('00000000-0000-0000-0000-00000000b001', 'viewer', 'tok-1', now() + interval '1 day');

select set_config('test.wife_ledger', (select id::text from ledgers where owner_id = '00000000-0000-0000-0000-00000000a001'), true);

-- Signup trigger
select is((select display_name from profiles where id = '00000000-0000-0000-0000-00000000a001'), 'Amina',
  'profile display name comes from metadata');
select is((select display_name from profiles where id = '00000000-0000-0000-0000-00000000a002'), 'husband',
  'profile display name falls back to the email prefix');
select is((select display_name from profiles where id = '00000000-0000-0000-0000-00000000a005'), 'Rahim Uddin',
  'a Google-style user falls back to full_name');
select is((select display_name from profiles where id = '00000000-0000-0000-0000-00000000a006'), 'User',
  'a user with no name and no email still gets a non-null display name');
select is((select count(*)::int from ledgers where kind = 'personal'), 6, 'each user got exactly one personal ledger');

-- Wife
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select is((select count(*)::int from ledgers where kind = 'personal'), 1, 'wife sees exactly her personal ledger');
select is((select count(*)::int from ledgers where owner_id = '00000000-0000-0000-0000-00000000a001'), 1, 'and it is hers');
select ok(public.can_write_ledger('00000000-0000-0000-0000-00000000c001'), 'wife can write the household ledger');
select ok(public.can_write_ledger(current_setting('test.wife_ledger')::uuid), 'wife can write her personal ledger');
select is((select count(*)::int from household_member_names where household_id = '00000000-0000-0000-0000-00000000b001'), 3,
  'wife sees the names of her household members');
select is((select count(*)::int from profiles), 1, 'profiles table itself stays self-only');
select is((select count(*)::int from household_invites), 1, 'owner sees the household invites');
select throws_ok($$insert into ledgers (kind, owner_id) values ('personal', '00000000-0000-0000-0000-00000000a004')$$,
  '42501', null, 'a client cannot create a ledger');
reset role;

-- Husband
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select is((select count(*)::int from ledgers where owner_id = '00000000-0000-0000-0000-00000000a001'), 0, 'husband sees none of wife''s personal ledger');
select is((select count(*)::int from ledgers where kind = 'personal'), 1, 'husband sees only his own personal ledger');
select ok(public.can_write_ledger('00000000-0000-0000-0000-00000000c001'), 'husband can write the household ledger');
select ok(not public.can_read_ledger(current_setting('test.wife_ledger')::uuid), 'husband cannot read wife''s personal ledger');
select ok(not public.can_write_ledger(current_setting('test.wife_ledger')::uuid), 'husband cannot write wife''s personal ledger');
select is((select count(*)::int from household_invites), 0, 'a non-owner partner does not see invites');
reset role;

-- Viewer
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a003","role":"authenticated"}';
select is((select count(*)::int from ledgers where owner_id = '00000000-0000-0000-0000-00000000a001'), 0, 'viewer sees none of wife''s personal ledger');
select ok(public.can_read_ledger('00000000-0000-0000-0000-00000000c001'), 'viewer can read the household ledger');
select ok(not public.can_write_ledger('00000000-0000-0000-0000-00000000c001'), 'viewer cannot write the household ledger');
select ok(not public.can_write_ledger(current_setting('test.wife_ledger')::uuid), 'viewer cannot write wife''s personal ledger');
reset role;

-- Stranger
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a004","role":"authenticated"}';
select is((select count(*)::int from ledgers where owner_id = '00000000-0000-0000-0000-00000000a001'), 0, 'stranger sees none of wife''s personal ledger');
select ok(not public.can_read_ledger('00000000-0000-0000-0000-00000000c001'), 'stranger cannot read the household ledger');
select ok(not public.can_write_ledger(current_setting('test.wife_ledger')::uuid), 'stranger cannot write wife''s personal ledger');
select is((select count(*)::int from household_member_names where household_id = '00000000-0000-0000-0000-00000000b001'), 0,
  'stranger sees no names from wife''s household');
select is((select count(*)::int from household_member_names where household_id <> '00000000-0000-0000-0000-00000000b002'), 0,
  'stranger sees no names outside their own household');
select is((select count(*)::int from household_member_names), 1, 'stranger sees only their own name');
reset role;

-- Membership constraints
select throws_ok($$insert into household_members (household_id, user_id, role)
  values ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-00000000a001', 'partner')$$,
  '23505', null, 'a second partner membership for the same user is rejected');
select lives_ok($$insert into household_members (household_id, user_id, role)
  values ('00000000-0000-0000-0000-00000000b002', '00000000-0000-0000-0000-00000000a001', 'viewer')$$,
  'the same user may be a viewer in another household');

select * from finish();
rollback;
