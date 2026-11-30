begin;
create extension if not exists pgtap with schema extensions;
select plan(49);

-- Fixtures (as postgres): same cast as 0002/0004.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000a001', 'wife@example.com', '{"display_name":"Amina"}'),
  ('00000000-0000-0000-0000-00000000a002', 'husband@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000a003', 'viewer@example.com', '{"display_name":"Mother"}'),
  ('00000000-0000-0000-0000-00000000a004', 'traveller@example.com', '{"display_name":"Nadia"}');
insert into households (id, name, owner_id) values
  ('00000000-0000-0000-0000-00000000b001', 'Home', '00000000-0000-0000-0000-00000000a001');
insert into household_members (household_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a001', 'partner'),
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a002', 'partner'),
  ('00000000-0000-0000-0000-00000000b001', '00000000-0000-0000-0000-00000000a003', 'viewer');
insert into ledgers (id, kind, household_id) values
  ('00000000-0000-0000-0000-00000000c001', 'household', '00000000-0000-0000-0000-00000000b001');
select set_config('test.husband_ledger', (select id::text from ledgers where owner_id = '00000000-0000-0000-0000-00000000a002'), true);
select set_config('test.viewer_ledger', (select id::text from ledgers where owner_id = '00000000-0000-0000-0000-00000000a003'), true);
update profiles set timezone = 'America/New_York', reminder_push = true, locale = 'en'
  where id = '00000000-0000-0000-0000-00000000a004';

create function public.due_ids(p_now timestamptz) returns uuid[]
language sql stable as $$
  select coalesce(array_agg(user_id order by user_id), '{}') from public.due_reminders(p_now);
$$;
grant execute on function public.due_ids(timestamptz) to service_role, authenticated;
create function public.is_due(p_user uuid, p_now timestamptz) returns boolean
language sql stable as $$ select p_user = any (public.due_ids(p_now)); $$;
grant execute on function public.is_due(uuid, timestamptz) to service_role;
create function public.rows_affected(stmt text) returns int language plpgsql as $$
declare n int;
begin execute stmt; get diagnostics n = row_count; return n; end $$;
grant execute on function public.rows_affected(text) to authenticated;

-- Schedule: Dhaka is UTC+6, so 21:00 local is 15:00Z.
set local role service_role;
select ok(not public.is_due('00000000-0000-0000-0000-00000000a001', '2026-11-30 14:59Z'),
  'not due at 20:59 Dhaka time');
select ok(public.is_due('00000000-0000-0000-0000-00000000a001', '2026-11-30 15:01Z'),
  'due at 21:01 Dhaka time');
select ok(public.is_due('00000000-0000-0000-0000-00000000a003', '2026-11-30 15:01Z'),
  'a viewer-only user is reminded about their personal ledger too');
select ok(not public.is_due('00000000-0000-0000-0000-00000000a004', '2026-11-30 15:01Z'),
  'a New York user at 10:01 local is not due');
select ok(public.is_due('00000000-0000-0000-0000-00000000a004', '2026-12-01 02:01Z'),
  'the same user is due at 21:01 New York time (02:01Z, still 30 Nov there)');

-- One reminder per local day.
select is(public.claim_reminder('00000000-0000-0000-0000-00000000a001', '2026-11-30'), true,
  'the service role claims a user for the day');
select is(public.claim_reminder('00000000-0000-0000-0000-00000000a001', '2026-11-30'), false,
  'claiming twice is harmless and loses');
select ok(not public.is_due('00000000-0000-0000-0000-00000000a001', '2026-11-30 15:01Z'),
  'not due again the same local day');
select ok(not public.is_due('00000000-0000-0000-0000-00000000a001', '2026-11-30 17:30Z'),
  'still not due later the same local day');
select ok(not public.is_due('00000000-0000-0000-0000-00000000a001', '2026-11-30 18:30Z'),
  'at 00:30 on 1 Dec Dhaka time the new day has not reached 21:00');
select ok(public.is_due('00000000-0000-0000-0000-00000000a001', '2026-12-01 15:01Z'),
  'due again the next day after 21:00');
select ok(public.is_due('00000000-0000-0000-0000-00000000a003', '2026-11-30 15:01Z'),
  'marking one user does not silence another');

-- Rows carry the contact details and channel flags; no amounts or ledger content.
select results_eq($$select email, locale, want_email, want_push, local_date from public.due_reminders('2026-12-01 02:01Z')
    where user_id = '00000000-0000-0000-0000-00000000a004'$$,
  $$values ('traveller@example.com'::text, 'en'::text, true, true, '2026-11-30'::date)$$,
  'a due row carries email, locale, channel flags and the user''s local date');
reset role;

-- logged_recently: created_by on an expense or plan item within the last 24 hours.
insert into expenses (ledger_id, spent_on, name, item_key, amount, payment_method, tier, created_by, created_at) values
  (current_setting('test.husband_ledger')::uuid, '2026-11-30', 'Rice', 'rice', 100, 'cash', 'necessity',
   '00000000-0000-0000-0000-00000000a002', '2026-11-30 14:00Z'),
  (current_setting('test.viewer_ledger')::uuid, '2026-11-29', 'Old tea', 'tea', 20, 'cash', 'want',
   '00000000-0000-0000-0000-00000000a003', '2026-11-29 14:00Z');
insert into plan_items (ledger_id, month, name, item_key, quantity, unit_price, tier, created_by, created_at) values
  (current_setting('test.viewer_ledger')::uuid, '2026-11-01', 'Lentils', 'dal', 1, 50, 'necessity',
   '00000000-0000-0000-0000-00000000a004', '2026-11-30 13:00Z');
set local role service_role;
select is((select logged_recently from public.due_reminders('2026-11-30 15:01Z')
    where user_id = '00000000-0000-0000-0000-00000000a002'), true, 'husband logged an expense at 14:00Z: true');
select is((select logged_recently from public.due_reminders('2026-11-30 15:01Z')
    where user_id = '00000000-0000-0000-0000-00000000a003'), false,
  'an expense 25 hours old does not count');
select is((select logged_recently from public.due_reminders('2026-12-01 02:01Z')
    where user_id = '00000000-0000-0000-0000-00000000a004'), true, 'a recent plan item counts too');
select is((select logged_recently from public.due_reminders('2026-12-01 15:30Z')
    where user_id = '00000000-0000-0000-0000-00000000a002'), false,
  'the expense ages out after 24 hours (a user with no marks stays due)');
set local role service_role;
select is((select logged_recently from public.due_reminders('2026-12-01 15:01Z')
    where user_id = '00000000-0000-0000-0000-00000000a001'), false,
  'wife logged nothing in the last 24 hours');
reset role;

-- Opt out.
update profiles set reminders_enabled = false where id = '00000000-0000-0000-0000-00000000a003';
set local role service_role;
select ok(not public.is_due('00000000-0000-0000-0000-00000000a003', '2026-11-30 23:00Z'),
  'reminders_enabled = false is never due');
reset role;

-- Access: only the service role runs the functions; no client touches the log.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select throws_ok($$select * from public.due_reminders('2026-11-30 15:01Z')$$, '42501', null,
  'an authenticated caller cannot run due_reminders');
select throws_ok($$select public.release_reminder('00000000-0000-0000-0000-00000000a002', '2026-11-30')$$, '42501', null,
  'an authenticated caller cannot release a claim');
select throws_ok($$select count(*) from public.reminder_log$$, '42501', null,
  'a client cannot read the reminder log');
reset role;
set local role anon;
select throws_ok($$select * from public.due_reminders('2026-11-30 15:01Z')$$, '42501', null,
  'an anonymous caller cannot run due_reminders');
reset role;

-- Push subscriptions: owner-only, one row per endpoint.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select lives_ok($$select public.save_push_subscription('https://push.example/e1', 'p256', 'authkey')$$,
  'wife saves a subscription');
select is((select count(*)::int from push_subscriptions), 1, 'wife sees her subscription');
select is((select user_id from push_subscriptions), '00000000-0000-0000-0000-00000000a001'::uuid,
  'the subscription belongs to the caller');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a002","role":"authenticated"}';
select is((select count(*)::int from push_subscriptions), 0, 'husband cannot see wife''s subscription');
select throws_ok($$insert into push_subscriptions (user_id, endpoint, p256dh, auth)
    values ('00000000-0000-0000-0000-00000000a001', 'https://push.example/e2', 'p', 'a')$$, '42501', null,
  'a client cannot insert a subscription for someone else');
select lives_ok($$select public.save_push_subscription('https://push.example/e1', 'p256b', 'authkeyb')$$,
  'the same browser re-subscribing as another user takes the endpoint over');
select is((select count(*)::int from push_subscriptions where p256dh = 'p256b'), 1, 'husband now owns the endpoint');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select is((select count(*)::int from push_subscriptions), 0, 'wife no longer has it');
select is(public.rows_affected($$delete from push_subscriptions$$), 0, 'wife cannot delete husband''s subscription');
reset role;

-- Profile validation: timezone must be a real zone, locale bn or en.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select lives_ok($$update profiles set timezone = 'Europe/London' where id = '00000000-0000-0000-0000-00000000a001'$$,
  'a real timezone is accepted');
select throws_ok($$update profiles set timezone = 'Mars/Olympus' where id = '00000000-0000-0000-0000-00000000a001'$$,
  '22023', null, 'an unknown timezone is refused');
select throws_ok($$update profiles set locale = 'fr' where id = '00000000-0000-0000-0000-00000000a001'$$,
  '23514', null, 'an unsupported locale is refused');
reset role;

-- Reminder times are five-minute steps up to 23:50 (the last cron tick of a day is 23:55).
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select throws_ok($$update profiles set reminder_time = '23:59' where id = '00000000-0000-0000-0000-00000000a001'$$,
  '23514', null, '23:59 is refused');
select throws_ok($$update profiles set reminder_time = '23:55' where id = '00000000-0000-0000-0000-00000000a001'$$,
  '23514', null, '23:55 (on the grid but past the last safe tick) is refused');
select throws_ok($$update profiles set reminder_time = '21:03' where id = '00000000-0000-0000-0000-00000000a001'$$,
  '23514', null, 'a time off the five-minute grid is refused');
select lives_ok($$update profiles set reminder_time = '23:50' where id = '00000000-0000-0000-0000-00000000a001'$$,
  '23:50 is accepted');
reset role;
set local role service_role;
select ok(not public.is_due('00000000-0000-0000-0000-00000000a001', '2026-12-02 23:49Z'),
  'a 23:50 reminder is not due at 23:49 local (London after the earlier zone change)');
select ok(public.is_due('00000000-0000-0000-0000-00000000a001', '2026-12-02 23:50Z'),
  'a 23:50 reminder is due at 23:50 local');

-- Claim before sending: one winner per user and local date; a release reopens it.
select is(public.claim_reminder('00000000-0000-0000-0000-00000000a002', '2026-12-05'), true, 'the first claim wins');
select is(public.claim_reminder('00000000-0000-0000-0000-00000000a002', '2026-12-05'), false,
  'a second claim for the same user and date loses');
select ok(not public.is_due('00000000-0000-0000-0000-00000000a002', '2026-12-05 15:01Z'),
  'a claimed user is not due');
select lives_ok($$select public.release_reminder('00000000-0000-0000-0000-00000000a002', '2026-12-05')$$,
  'the claim is released');
select is(public.claim_reminder('00000000-0000-0000-0000-00000000a002', '2026-12-05'), true,
  'after a release the user can be claimed again');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000a001","role":"authenticated"}';
select throws_ok($$select public.claim_reminder('00000000-0000-0000-0000-00000000a002', '2026-12-06')$$, '42501', null,
  'an authenticated caller cannot claim or release');
reset role;

-- The schedule is installed.
select is((select count(*)::int from cron.job where jobname = 'send-reminders'), 1,
  'the send-reminders cron job is scheduled');

select hasnt_function('public', 'mark_reminded', 'the unused mark_reminded is gone');
select * from finish();
rollback;
