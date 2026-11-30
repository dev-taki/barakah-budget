-- Budget schema: months, income, verdicts, plan items, expenses and transfers.
-- Every ledger-scoped table reads through can_read_ledger and writes through can_write_ledger.

create table months (
  ledger_id uuid not null references ledgers on delete cascade,
  month date not null check (extract(day from month) = 1),
  saving_goal numeric(12,2) not null default 0 check (saving_goal >= 0),
  primary key (ledger_id, month)
);

create table income_lines (
  id uuid primary key default gen_random_uuid(),
  ledger_id uuid not null references ledgers on delete cascade,
  month date not null check (extract(day from month) = 1),
  label text not null,
  amount numeric(12,2) not null check (amount >= 0),
  kind text not null check (kind in ('exact', 'average'))
);

create table verdicts (
  ledger_id uuid not null references ledgers on delete cascade,
  item_key text not null,
  tier text not null check (tier in ('necessity', 'need', 'want')),
  answers jsonb not null default '{}'::jsonb,
  override_reason text,
  updated_at timestamptz not null default now(),
  primary key (ledger_id, item_key)
);

create table plan_items (
  id uuid primary key default gen_random_uuid(),
  ledger_id uuid not null references ledgers on delete cascade,
  month date not null check (extract(day from month) = 1),
  name text not null,
  item_key text not null,
  quantity numeric not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  tier text not null check (tier in ('necessity', 'need', 'want')),
  excess boolean not null default false,
  created_by uuid default auth.uid(),
  unique (id, ledger_id)
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  ledger_id uuid not null references ledgers on delete cascade,
  spent_on date not null,
  name text not null,
  item_key text not null,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('cash', 'bkash', 'nagad', 'bank', 'card')),
  plan_item_id uuid,
  tier text not null check (tier in ('necessity', 'need', 'want')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  -- Same-ledger link only: FK checks bypass RLS, so the ledger is part of the key.
  foreign key (plan_item_id, ledger_id) references plan_items (id, ledger_id) on delete set null (plan_item_id)
);

create table transfers (
  id uuid primary key default gen_random_uuid(),
  from_ledger_id uuid not null references ledgers on delete cascade,
  to_ledger_id uuid not null references ledgers on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  transferred_on date not null,
  created_by uuid default auth.uid(),
  check (from_ledger_id <> to_ledger_id)
);

create index income_lines_ledger_month on income_lines (ledger_id, month);
create index plan_items_ledger_month on plan_items (ledger_id, month);
create index expenses_ledger_spent_on on expenses (ledger_id, spent_on);
create index transfers_from on transfers (from_ledger_id);
create index transfers_to on transfers (to_ledger_id);

-- Row-level security
alter table months enable row level security;
alter table income_lines enable row level security;
alter table verdicts enable row level security;
alter table plan_items enable row level security;
alter table expenses enable row level security;
alter table transfers enable row level security;

create policy months_select on months for select using (can_read_ledger(ledger_id));
create policy months_insert on months for insert with check (can_write_ledger(ledger_id));
create policy months_update on months for update using (can_write_ledger(ledger_id)) with check (can_write_ledger(ledger_id));
create policy months_delete on months for delete using (can_write_ledger(ledger_id));

create policy income_lines_select on income_lines for select using (can_read_ledger(ledger_id));
create policy income_lines_insert on income_lines for insert with check (can_write_ledger(ledger_id));
create policy income_lines_update on income_lines for update using (can_write_ledger(ledger_id)) with check (can_write_ledger(ledger_id));
create policy income_lines_delete on income_lines for delete using (can_write_ledger(ledger_id));

create policy verdicts_select on verdicts for select using (can_read_ledger(ledger_id));
create policy verdicts_insert on verdicts for insert with check (can_write_ledger(ledger_id));
create policy verdicts_update on verdicts for update using (can_write_ledger(ledger_id)) with check (can_write_ledger(ledger_id));
create policy verdicts_delete on verdicts for delete using (can_write_ledger(ledger_id));

create policy plan_items_select on plan_items for select using (can_read_ledger(ledger_id));
create policy plan_items_insert on plan_items for insert with check (can_write_ledger(ledger_id) and created_by = auth.uid());
create policy plan_items_update on plan_items for update using (can_write_ledger(ledger_id)) with check (can_write_ledger(ledger_id));
create policy plan_items_delete on plan_items for delete using (can_write_ledger(ledger_id));

create policy expenses_select on expenses for select using (can_read_ledger(ledger_id));
create policy expenses_insert on expenses for insert with check (can_write_ledger(ledger_id) and created_by = auth.uid());
create policy expenses_update on expenses for update using (can_write_ledger(ledger_id)) with check (can_write_ledger(ledger_id));
create policy expenses_delete on expenses for delete using (can_write_ledger(ledger_id));

-- A transfer links a personal ledger to a household ledger. Only someone who may write both
-- sides (the personal owner, who is also a partner) can create or remove one; there is no update.
create policy transfers_select on transfers for select
  using (can_read_ledger(from_ledger_id) or can_read_ledger(to_ledger_id));
create policy transfers_insert on transfers for insert
  with check (can_write_ledger(from_ledger_id) and can_write_ledger(to_ledger_id) and created_by = auth.uid());
create policy transfers_delete on transfers for delete
  using (can_write_ledger(from_ledger_id) and can_write_ledger(to_ledger_id));

-- One row per side of a transfer the caller can read. Runs with the owner's rights on purpose
-- (the counterpart's profile is not readable by the caller) and so exposes only these columns,
-- filtered by can_read_ledger on the side being reported. The counterpart name is the display
-- name of the personal ledger's owner when the other side is personal; when the other side is
-- the household ledger it is the household's name, and only if the caller can read it.
create view transfer_view with (security_barrier = true) as
  select t.id,
         side.ledger_id,
         side.direction,
         case
           when cl.kind = 'personal' then p.display_name
           when can_read_ledger(side.counterpart_id) then h.name
         end as counterpart_name,
         t.amount,
         t.transferred_on
  from transfers t
  cross join lateral (
    values
      (t.from_ledger_id, 'out'::text, t.to_ledger_id),
      (t.to_ledger_id, 'in'::text, t.from_ledger_id)
  ) as side(ledger_id, direction, counterpart_id)
  join ledgers cl on cl.id = side.counterpart_id
  left join profiles p on p.id = cl.owner_id
  left join households h on h.id = cl.household_id
  where can_read_ledger(side.ledger_id);

-- Explicit privileges (see 0001): the budget tables are read and written under the policies above;
-- a transfer is insert-and-delete only; the view is read-only.
revoke all on months, income_lines, verdicts, plan_items, expenses, transfers, transfer_view from anon, authenticated;
grant select, insert, update, delete on months, income_lines, verdicts, plan_items, expenses to authenticated;
grant select, insert, delete on transfers to authenticated;
grant select on transfer_view to authenticated;

-- An entry stays in the ledger it was written to: the update policies check only that the writer
-- may write the new ledger, so without this a partner could move a household row into their own
-- personal ledger (or the reverse). A trigger rather than column grants, because an upsert names
-- every column in its SET list, ledger_id included, even when the value does not change.
create function public.forbid_ledger_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.ledger_id is distinct from old.ledger_id then
    raise exception 'an entry cannot move to another ledger' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger months_ledger_immutable before update on months
  for each row execute function public.forbid_ledger_change();
create trigger income_lines_ledger_immutable before update on income_lines
  for each row execute function public.forbid_ledger_change();
create trigger verdicts_ledger_immutable before update on verdicts
  for each row execute function public.forbid_ledger_change();
create trigger plan_items_ledger_immutable before update on plan_items
  for each row execute function public.forbid_ledger_change();
create trigger expenses_ledger_immutable before update on expenses
  for each row execute function public.forbid_ledger_change();

-- Opens a month: creates its row, and only when this call created it, copies the latest earlier
-- month's saving goal and income lines. One function call is one transaction, so a failure leaves
-- no half-opened month, and a concurrent caller blocks on the unique key until the winner commits
-- and then reads the copied lines. Does nothing for a caller who cannot write the ledger.
create function public.ensure_month(p_ledger uuid, p_month date) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  prev_month date;
  prev_goal numeric(12,2);
  created int;
begin
  if not public.can_write_ledger(p_ledger) then
    return;
  end if;
  select m.month, m.saving_goal into prev_month, prev_goal
    from public.months m
    where m.ledger_id = p_ledger and m.month < p_month
    order by m.month desc limit 1;
  insert into public.months (ledger_id, month, saving_goal)
    values (p_ledger, p_month, coalesce(prev_goal, 0))
    on conflict do nothing;
  get diagnostics created = row_count;
  if created = 1 and prev_month is not null then
    insert into public.income_lines (ledger_id, month, label, amount, kind)
      select ledger_id, p_month, label, amount, kind
      from public.income_lines
      where ledger_id = p_ledger and month = prev_month;
  end if;
end;
$$;
revoke all on function public.ensure_month(uuid, date) from public, anon;
grant execute on function public.ensure_month(uuid, date) to authenticated;
