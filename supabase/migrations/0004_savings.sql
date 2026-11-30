-- Savings sectors: where each month's savings go, with running balances, and the month close
-- that allocates what was actually saved. The app records numbers only; it moves no real money.

create table savings_sectors (
  id uuid primary key default gen_random_uuid(),
  ledger_id uuid not null references ledgers on delete cascade,
  name text not null check (btrim(name) <> ''),
  -- 'family' is the sector the Sunnah template adds; the kind is its stable marker, whatever its name.
  kind text not null check (kind in ('emergency', 'sadaqah', 'investment', 'goal', 'family', 'custom', 'unallocated')),
  target_amount numeric(12,2) check (target_amount >= 0),
  -- A suggestion, never a ruling; null means "not part of the split".
  split_percent numeric(5,2) check (split_percent between 0 and 100),
  -- Or a fixed amount per month; a sector has at most one of the two. Written only by set_sector_splits.
  split_amount numeric(12,2) check (split_amount >= 0),
  sort int not null default 0,
  check (split_percent is null or split_amount is null)
);
-- Every ledger has exactly one place for money nobody has assigned yet.
create unique index one_unallocated_sector on savings_sectors (ledger_id) where kind = 'unallocated';
create unique index one_family_sector on savings_sectors (ledger_id) where kind = 'family';
create index savings_sectors_ledger on savings_sectors (ledger_id);

create table sector_entries (
  id uuid primary key default gen_random_uuid(),
  sector_id uuid not null references savings_sectors on delete cascade,
  month date not null check (extract(day from month) = 1),
  -- Positive is a deposit, negative a withdrawal.
  amount numeric(12,2) not null check (amount <> 0),
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index sector_entries_sector on sector_entries (sector_id);

-- A month is closed once. Rows are written only by close_month.
create table month_closes (
  ledger_id uuid not null references ledgers on delete cascade,
  month date not null check (extract(day from month) = 1),
  closed_at timestamptz not null default now(),
  closed_by uuid default auth.uid(),
  primary key (ledger_id, month)
);

alter table savings_sectors enable row level security;
alter table sector_entries enable row level security;
alter table month_closes enable row level security;

create policy sectors_select on savings_sectors for select using (can_read_ledger(ledger_id));
-- Clients add only custom sectors and the Sunnah template's family sector; the defaults and the
-- unallocated sector come from the seed trigger.
-- A new sector carries no split; set_sector_splits sets it, so the 100% sum cannot be broken here.
create policy sectors_insert on savings_sectors for insert
  with check (can_write_ledger(ledger_id) and kind in ('custom', 'family') and split_percent is null and split_amount is null);
create policy sectors_update on savings_sectors for update
  using (can_write_ledger(ledger_id)) with check (can_write_ledger(ledger_id));
-- Nothing disappears: a sector holding money, and the unallocated sector, cannot be deleted.
-- (Policies do not apply to the cascade from a deleted ledger.)
create policy sectors_delete on savings_sectors for delete using (
  can_write_ledger(ledger_id)
  and kind <> 'unallocated'
  and coalesce((select sum(e.amount) from sector_entries e where e.sector_id = savings_sectors.id), 0) = 0
);

-- An entry has no ledger of its own; its sector's ledger decides. The subquery runs under the
-- caller's rights, so a sector the caller cannot read matches nothing.
create policy entries_select on sector_entries for select
  using (exists (select 1 from savings_sectors s where s.id = sector_id and can_read_ledger(s.ledger_id)));
create policy entries_insert on sector_entries for insert with check (
  created_by = auth.uid()
  and exists (select 1 from savings_sectors s where s.id = sector_id and can_write_ledger(s.ledger_id))
);
create policy entries_update on sector_entries for update
  using (exists (select 1 from savings_sectors s where s.id = sector_id and can_write_ledger(s.ledger_id)))
  with check (exists (select 1 from savings_sectors s where s.id = sector_id and can_write_ledger(s.ledger_id)));
create policy entries_delete on sector_entries for delete
  using (exists (select 1 from savings_sectors s where s.id = sector_id and can_write_ledger(s.ledger_id)));

create policy month_closes_select on month_closes for select using (can_read_ledger(ledger_id));

-- Explicit privileges (see 0001). month_closes is written only by close_month.
revoke all on savings_sectors, sector_entries, month_closes from anon, authenticated;
grant select, insert, delete on savings_sectors, sector_entries to authenticated;
grant select on month_closes to authenticated;
-- Structural columns are fixed at insert: a sector keeps its ledger and kind, an entry its sector,
-- so nothing can be re-homed into a ledger the writer does not own by a policy-passing update.
-- No table-level update, so these column grants are the whole of it.
grant update (name, target_amount, sort) on savings_sectors to authenticated;
grant update (amount, note) on sector_entries to authenticated;

create trigger sector_entries_created_by_immutable before update on sector_entries
  for each row execute function forbid_created_by_change();

-- Balance per sector, read with the caller's rights so the policies above decide who sees what.
create view sector_balances with (security_invoker = true) as
  select s.id as sector_id, s.ledger_id, coalesce(sum(e.amount), 0)::numeric(14,2) as balance
  from savings_sectors s
  left join sector_entries e on e.sector_id = s.id
  group by s.id, s.ledger_id;
revoke all on sector_balances from anon, authenticated;
grant select on sector_balances to authenticated;

-- Default sectors for every ledger, however it is created (signup, create_household, tests).
create function seed_savings_sectors() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.savings_sectors (ledger_id, name, kind, split_percent, sort) values
    (new.id, 'জরুরি তহবিল', 'emergency', 40, 1),
    (new.id, 'সদকা', 'sadaqah', 10, 2),
    (new.id, 'হালাল বিনিয়োগ', 'investment', 30, 3),
    (new.id, 'লক্ষ্য', 'goal', 20, 4),
    (new.id, 'অবণ্টিত', 'unallocated', null, 5);
  return new;
end;
$$;
revoke all on function seed_savings_sectors() from public, anon, authenticated;
create trigger ledgers_seed_sectors after insert on ledgers
  for each row execute function seed_savings_sectors();

-- Ledgers that existed before this migration.
insert into savings_sectors (ledger_id, name, kind, split_percent, sort)
select l.id, d.name, d.kind, d.pct, d.sort
from ledgers l
cross join (values
  ('জরুরি তহবিল', 'emergency', 40::numeric, 1), ('সদকা', 'sadaqah', 10, 2),
  ('হালাল বিনিয়োগ', 'investment', 30, 3), ('লক্ষ্য', 'goal', 20, 4), ('অবণ্টিত', 'unallocated', null, 5)
) as d(name, kind, pct, sort)
where not exists (select 1 from savings_sectors s where s.ledger_id = l.id);

-- Sets the monthly split of a ledger's sectors, atomically. p_splits is an array of
-- {sector_id, percent?, amount?}: percent or fixed amount per sector, never both; omitting both
-- clears it. Sectors not listed keep their split. The percents of a ledger may not sum above 100.
create function set_sector_splits(p_ledger uuid, p_splits jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e jsonb;
  sid uuid;
  pct numeric(5,2);
  amt numeric(12,2);
  n int;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not public.can_write_ledger(p_ledger) then
    raise exception 'not allowed to change this ledger''s split' using errcode = '42501';
  end if;
  if jsonb_typeof(p_splits) is distinct from 'array' then
    raise exception 'splits must be an array' using errcode = '22023';
  end if;
  for e in select * from jsonb_array_elements(p_splits) loop
    sid := (e ->> 'sector_id')::uuid;
    pct := (e ->> 'percent')::numeric(5,2);
    amt := (e ->> 'amount')::numeric(12,2);
    if pct is not null and amt is not null then
      raise exception 'a sector has a percent or an amount, not both' using errcode = '22023';
    end if;
    update public.savings_sectors set split_percent = pct, split_amount = amt
      where id = sid and ledger_id = p_ledger and (kind <> 'unallocated' or (pct is null and amt is null));
    get diagnostics n = row_count;
    if n = 0 then
      raise exception 'sector does not belong to this ledger, or cannot be split' using errcode = '42501';
    end if;
  end loop;
  if coalesce((select sum(split_percent) from public.savings_sectors where ledger_id = p_ledger), 0) > 100 then
    raise exception 'the percents add up to more than 100' using errcode = '22023';
  end if;
end;
$$;
revoke all on function set_sector_splits(uuid, jsonb) from public, anon;
grant execute on function set_sector_splits(uuid, jsonb) to authenticated;

-- Whether a month has ended on the clock of the given timezone at the given instant. The client's
-- needsMonthClose reads the same clock (the profile timezone), so the prompt and the server agree.
create function month_has_ended(p_month date, p_tz text, p_at timestamptz) returns boolean
language sql immutable set search_path = '' as $$
  select p_month < date_trunc('month', p_at at time zone p_tz)::date;
$$;
revoke all on function month_has_ended(date, text, timestamptz) from public, anon;
grant execute on function month_has_ended(date, text, timestamptz) to authenticated;

-- Closes a month: allocates what was saved across sectors and records the close, atomically.
-- p_entries is an array of {sector_id, amount, note?}. Runs with the owner's rights because
-- clients cannot write month_closes, so every check is made here against auth.uid().
create function close_month(p_ledger uuid, p_month date, p_entries jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  e jsonb;
  sid uuid;
  amt numeric(12,2);
  tz text;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not public.can_write_ledger(p_ledger) then
    raise exception 'not allowed to close this ledger''s month' using errcode = '42501';
  end if;
  if extract(day from p_month) <> 1 then
    raise exception 'month must be the first day of a month' using errcode = '22023';
  end if;
  -- A close cannot be undone, so only a month that has ended on the caller's own clock closes.
  select coalesce(timezone, 'Asia/Dhaka') into tz from public.profiles where id = uid;
  if not public.month_has_ended(p_month, coalesce(tz, 'Asia/Dhaka'), now()) then
    raise exception 'this month has not ended yet' using errcode = '22023';
  end if;
  if jsonb_typeof(p_entries) is distinct from 'array' then
    raise exception 'entries must be an array' using errcode = '22023';
  end if;
  if exists (select 1 from public.month_closes where ledger_id = p_ledger and month = p_month) then
    raise exception 'this month is already closed' using errcode = '23505';
  end if;

  insert into public.month_closes (ledger_id, month, closed_by) values (p_ledger, p_month, uid);

  for e in select * from jsonb_array_elements(p_entries) loop
    sid := (e ->> 'sector_id')::uuid;
    amt := (e ->> 'amount')::numeric(12,2);
    if amt is null or amt <= 0 then
      raise exception 'each allocation must be more than zero' using errcode = '22023';
    end if;
    -- An entry may only land in a sector of this ledger.
    if not exists (select 1 from public.savings_sectors where id = sid and ledger_id = p_ledger) then
      raise exception 'sector does not belong to this ledger' using errcode = '42501';
    end if;
    insert into public.sector_entries (sector_id, month, amount, note, created_by)
      values (sid, p_month, amt, nullif(btrim(e ->> 'note'), ''), uid);
  end loop;
end;
$$;
revoke all on function close_month(uuid, date, jsonb) from public, anon;
grant execute on function close_month(uuid, date, jsonb) to authenticated;
