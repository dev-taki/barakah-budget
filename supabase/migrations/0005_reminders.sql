-- Daily reminders: web push subscriptions, a per-day send log, the "who is due" query the
-- send-reminders Edge Function runs, and profile validation (an invalid timezone would break
-- due_reminders and close_month).

-- Profile validation ---------------------------------------------------------------------

alter table profiles add constraint profiles_locale_check check (locale in ('bn', 'en'));

-- Cron ticks every five minutes and due-ness looks only at the current local date, so the last
-- tick of a local day is 23:55 and a time later than 23:50 could never fire. Five-minute steps
-- from 00:00 to 23:50 are the times that always do.
alter table profiles add constraint profiles_reminder_time_check check (
  extract(minute from reminder_time)::int % 5 = 0
  and extract(second from reminder_time) = 0
  and reminder_time <= '23:50');

create function validate_profile_timezone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'unknown timezone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger profiles_validate_timezone before insert or update of timezone on profiles
  for each row execute function validate_profile_timezone();

-- Plan items had no creation time; "logged anything in the last 24 hours" needs one.
alter table plan_items add column created_at timestamptz not null default now();

-- Tables ---------------------------------------------------------------------------------

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references profiles on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null
);
create index push_subscriptions_user on push_subscriptions (user_id);

create table reminder_log (
  user_id uuid not null references profiles on delete cascade,
  local_date date not null,
  primary key (user_id, local_date)
);

alter table push_subscriptions enable row level security;
alter table reminder_log enable row level security;

create policy push_subscriptions_select_own on push_subscriptions for select using (user_id = auth.uid());
create policy push_subscriptions_delete_own on push_subscriptions for delete using (user_id = auth.uid());

-- Clients read and delete their own subscriptions; they save one through
-- save_push_subscription, and never touch the log.
revoke all on push_subscriptions, reminder_log from anon;
revoke all on reminder_log from authenticated;
revoke insert, update, truncate on push_subscriptions from authenticated;

-- Saves the caller's browser subscription. An endpoint identifies one browser, so when a
-- different account signs in on it the row moves to that account (a plain upsert could not,
-- because row-level security hides the previous owner's row).
create function save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;
revoke all on function save_push_subscription(text, text, text) from public, anon;
grant execute on function save_push_subscription(text, text, text) to authenticated;

-- Who is due ------------------------------------------------------------------------------

-- A user is due when reminders are on, their local clock has reached their reminder time, and
-- they have not been reminded for that local date. Every user has a personal ledger, so a
-- viewer-only member is reminded too. local_date is the date to hand back to mark_reminded.
-- Rows carry no amounts or ledger content.
create function due_reminders(p_now timestamptz)
returns table (user_id uuid, email text, locale text, logged_recently boolean, want_email boolean, want_push boolean, local_date date)
language sql stable security definer set search_path = '' as $$
  select p.id, u.email::text, p.locale,
    exists (select 1 from public.expenses e
            where e.created_by = p.id and e.created_at > p_now - interval '24 hours' and e.created_at <= p_now)
    or exists (select 1 from public.plan_items i
               where i.created_by = p.id and i.created_at > p_now - interval '24 hours' and i.created_at <= p_now),
    p.reminder_email, p.reminder_push, (p_now at time zone p.timezone)::date
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.reminders_enabled
    and (p_now at time zone p.timezone)::time >= p.reminder_time
    and not exists (select 1 from public.reminder_log l
                    where l.user_id = p.id and l.local_date = (p_now at time zone p.timezone)::date);
$$;

create function mark_reminded(p_user uuid, p_local_date date) returns void
language sql security definer set search_path = '' as $$
  insert into public.reminder_log (user_id, local_date) values (p_user, p_local_date)
  on conflict do nothing;
$$;

-- The Edge Function claims a user before sending, so overlapping runs cannot both send, and
-- releases the claim only when every attempted channel failed so the next run retries.
-- claim_reminder is true only for the call that inserted the row.
create function claim_reminder(p_user uuid, p_local_date date) returns boolean
language plpgsql security definer set search_path = '' as $$
declare inserted int;
begin
  insert into public.reminder_log (user_id, local_date) values (p_user, p_local_date)
  on conflict do nothing;
  get diagnostics inserted = row_count;
  return inserted = 1;
end;
$$;

create function release_reminder(p_user uuid, p_local_date date) returns void
language sql security definer set search_path = '' as $$
  delete from public.reminder_log where user_id = p_user and local_date = p_local_date;
$$;

revoke all on function due_reminders(timestamptz), mark_reminded(uuid, date),
  claim_reminder(uuid, date), release_reminder(uuid, date) from public, anon, authenticated;
grant execute on function due_reminders(timestamptz), mark_reminded(uuid, date),
  claim_reminder(uuid, date), release_reminder(uuid, date) to service_role;

-- Schedule --------------------------------------------------------------------------------

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- The job reads the project URL and service-role key from Vault when it RUNS, so this
-- migration applies cleanly where those secrets do not exist (a local reset): the job then
-- fails at runtime, harmlessly. A real project stores both in Vault (the self-host guide lists the steps).
select cron.schedule('send-reminders', '*/5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-reminders',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'))
  )
$$);
