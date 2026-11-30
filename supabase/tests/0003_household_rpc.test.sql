begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000a001', 'wife@example.com', '{"display_name":"Amina"}'),
  ('00000000-0000-0000-0000-00000000a002', 'husband@example.com', '{"display_name":"Karim"}'),
  ('00000000-0000-0000-0000-00000000a003', 'viewer@example.com', '{"display_name":"Mother"}'),
  ('00000000-0000-0000-0000-00000000a004', 'stranger@example.com', '{"display_name":"Outsider"}');

-- Anonymous callers cannot reach the functions at all.
set local role anon;
select throws_ok($$select public.create_household('x')$$, '42501', null, 'anon cannot create a household');
reset role;

-- Wife creates the household and invites her husband and her mother.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select set_config('test.h', public.create_household('আমাদের সংসার')::text, true);
select set_config('test.hl', (select id::text from public.ledgers where household_id = current_setting('test.h')::uuid), true);
select is((select owner_id from public.households where id = current_setting('test.h')::uuid),
  '00000000-0000-0000-0000-00000000a001'::uuid, 'creator is the owner');
select is((select role from public.household_members where household_id = current_setting('test.h')::uuid
  and user_id = '00000000-0000-0000-0000-00000000a001'), 'partner', 'creator is a partner');
select is((select count(*)::int from public.ledgers where household_id = current_setting('test.h')::uuid), 1,
  'the household got its ledger');
select throws_ok($$select public.create_household('Second')$$, null, null,
  'a partner cannot create a second household');
select throws_ok($$select public.create_invite(current_setting('test.h')::uuid, 'admin')$$, null, null,
  'an invite role must be partner or viewer');
select set_config('test.tok', public.create_invite(current_setting('test.h')::uuid, 'partner'), true);
select set_config('test.tok2', public.create_invite(current_setting('test.h')::uuid, 'partner'), true);
select set_config('test.tokv', public.create_invite(current_setting('test.h')::uuid, 'viewer'), true);
select ok(length(current_setting('test.tok')) >= 32 and current_setting('test.tok') !~ '[+/=]', 'token is long and URL-safe');
select is((select count(*)::int from public.household_invites where expires_at > now() + interval '6 days 23 hours'
  and expires_at <= now() + interval '7 days'), 3, 'invites expire in 7 days');
reset role;

-- Make tok2 expired.
update public.household_invites set expires_at = now() - interval '1 minute' where token = current_setting('test.tok2');

-- Stranger cannot invite to a household they are not in.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a004","role":"authenticated"}';
select throws_ok($$select public.create_invite(current_setting('test.h')::uuid, 'viewer')$$, null, null,
  'a non-member cannot create an invite');
select throws_ok($$select public.accept_invite('no-such-token')$$, null, null, 'an unknown token raises');
select throws_ok($$select public.accept_invite(current_setting('test.tok2'))$$, null, null, 'an expired token raises');
reset role;

-- Husband accepts.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select is(public.accept_invite(current_setting('test.tok')), current_setting('test.h')::uuid, 'accept returns the household id');
select ok(public.can_write_ledger((select id from public.ledgers where household_id = current_setting('test.h')::uuid)),
  'husband can write the household ledger');
select throws_ok($$select public.create_invite(current_setting('test.h')::uuid, 'viewer')$$, null, null,
  'a non-owner partner cannot create an invite');
select lives_ok($$insert into public.expenses (ledger_id, spent_on, name, item_key, amount, payment_method, tier)
  values ((select id from public.ledgers where household_id = current_setting('test.h')::uuid),
  '2026-11-02', 'Fish', 'fish', 300, 'cash', 'necessity')$$, 'husband logs a household expense');
reset role;

-- Reused token raises (stranger tries husband's token).
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a004","role":"authenticated"}';
select throws_ok($$select public.accept_invite(current_setting('test.tok'))$$, null, null, 'a reused token raises');
reset role;

-- Viewer joins via the viewer invite.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a003","role":"authenticated"}';
select public.accept_invite(current_setting('test.tokv'));
select ok(not public.can_write_ledger((select id from public.ledgers where household_id = current_setting('test.h')::uuid)),
  'a viewer cannot write');
reset role;

-- Wife removes the husband.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select throws_ok($$select public.remove_member(current_setting('test.h')::uuid, '00000000-0000-0000-0000-00000000a001')$$,
  null, null, 'the owner cannot remove themselves');
select lives_ok($$select public.remove_member(current_setting('test.h')::uuid, '00000000-0000-0000-0000-00000000a002')$$,
  'the owner removes the husband');
select is((select created_by from public.expenses where item_key = 'fish'), '00000000-0000-0000-0000-00000000a002'::uuid,
  'his expense stays, still attributed to him');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select is((select count(*)::int from public.expenses where ledger_id = current_setting('test.hl')::uuid), 0,
  'the removed husband sees nothing');
select throws_ok($$insert into public.expenses (ledger_id, spent_on, name, item_key, amount, payment_method, tier)
  values (current_setting('test.hl')::uuid, '2026-11-03', 'x', 'x', 1, 'cash', 'want')$$,
  '42501', null, 'and cannot write');
select throws_ok($$select public.remove_member(current_setting('test.h')::uuid, '00000000-0000-0000-0000-00000000a003')$$,
  null, null, 'a non-owner cannot remove members');
reset role;

-- created_by is immutable, so a partner cannot re-attribute entries or probe other users' names.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select lives_ok($$insert into public.plan_items (ledger_id, month, name, item_key, quantity, unit_price, tier)
  values (current_setting('test.hl')::uuid, '2026-11-01', 'Rice', 'rice', 1, 100, 'necessity')$$, 'wife plans a household item');
select throws_ok($$update public.expenses set created_by = '00000000-0000-0000-0000-00000000a004' where item_key = 'fish'$$,
  '42501', null, 'created_by on an expense cannot be changed');
select throws_ok($$update public.plan_items set created_by = '00000000-0000-0000-0000-00000000a004' where item_key = 'rice'$$,
  '42501', null, 'created_by on a plan item cannot be changed');
select is((select count(*)::int from public.household_author_names(current_setting('test.h')::uuid)
  where user_id = '00000000-0000-0000-0000-00000000a004'), 0, 'author names do not gain an outsider');
reset role;

-- Author names: the removed husband is still named on his old expense, but only members may ask.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select is((select display_name from public.household_author_names(current_setting('test.h')::uuid)
  where user_id = '00000000-0000-0000-0000-00000000a002' and not is_member), 'Karim',
  'wife gets the removed husband''s name with is_member = false');
select is((select is_member from public.household_author_names(current_setting('test.h')::uuid)
  where user_id = '00000000-0000-0000-0000-00000000a001'), true, 'current members are flagged is_member');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a004","role":"authenticated"}';
select is((select count(*)::int from public.household_author_names(current_setting('test.h')::uuid)), 0,
  'a stranger gets no author names');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select is((select count(*)::int from public.household_author_names(current_setting('test.h')::uuid)), 0,
  'a removed member gets no author names');
reset role;

-- Husband rejoins (new invite) so ownership can pass to a partner; wife leaves.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select set_config('test.tok3', public.create_invite(current_setting('test.h')::uuid, 'partner'), true);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select public.accept_invite(current_setting('test.tok3'));
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select public.leave_household(current_setting('test.h')::uuid);
reset role;
select is((select owner_id from public.households where id = current_setting('test.h')::uuid),
  '00000000-0000-0000-0000-00000000a002'::uuid, 'ownership passed to the remaining partner');

-- Husband leaves; only the viewer remains, so the household cannot be orphaned: he is refused.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select throws_ok($$select public.leave_household(current_setting('test.h')::uuid)$$, null, null,
  'the last partner cannot leave while a viewer remains');
reset role;
-- Viewer leaves, then the husband leaves last: the household and ledger are deleted.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a003","role":"authenticated"}';
select public.leave_household(current_setting('test.h')::uuid);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select public.leave_household(current_setting('test.h')::uuid);
reset role;
select is((select count(*)::int from public.households where id = current_setting('test.h')::uuid)
  + (select count(*)::int from public.ledgers where kind = 'household')
  + (select count(*)::int from public.expenses), 0, 'the last member leaving deletes household, ledger and budget rows');

select * from finish();
rollback;
