-- Core schema: profiles, households, members, invites, ledgers, and the access helpers
-- every later table builds its row-level security on.

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null,
  locale text not null default 'bn',
  timezone text not null default 'Asia/Dhaka',
  reminder_time time not null default '21:00',
  reminders_enabled boolean not null default true,
  reminder_email boolean not null default true,
  reminder_push boolean not null default false
);

create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references profiles
);

create table household_members (
  household_id uuid not null references households on delete cascade,
  user_id uuid not null references profiles on delete cascade,
  role text not null check (role in ('partner', 'viewer')),
  primary key (household_id, user_id)
);
-- A user is a partner in at most one household; viewer memberships do not count.
create unique index one_partner_household on household_members (user_id) where role = 'partner';

create table household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households on delete cascade,
  role text not null check (role in ('partner', 'viewer')),
  token text not null unique,
  expires_at timestamptz not null,
  accepted_by uuid references profiles
);

create table ledgers (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('household', 'personal')),
  household_id uuid unique references households on delete cascade,
  owner_id uuid unique references profiles on delete cascade,
  check ((kind = 'household') = (household_id is not null) and (kind = 'personal') = (owner_id is not null))
);

-- Access helpers. security definer so policies can consult membership without recursing
-- into the membership table's own policy; search_path is pinned against hijacking.
create function is_household_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = h and user_id = auth.uid());
$$;

create function is_household_owner(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from households where id = h and owner_id = auth.uid());
$$;

create function can_read_ledger(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from ledgers
    where id = l
      and case kind
        when 'personal' then owner_id = auth.uid()
        else exists (select 1 from household_members m where m.household_id = ledgers.household_id and m.user_id = auth.uid())
      end
  );
$$;

create function can_write_ledger(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from ledgers
    where id = l
      and case kind
        when 'personal' then owner_id = auth.uid()
        else exists (select 1 from household_members m
                     where m.household_id = ledgers.household_id and m.user_id = auth.uid() and m.role = 'partner')
      end
  );
$$;

revoke execute on function is_household_member(uuid), is_household_owner(uuid),
  can_read_ledger(uuid), can_write_ledger(uuid) from public, anon;
grant execute on function is_household_member(uuid), is_household_owner(uuid),
  can_read_ledger(uuid), can_write_ledger(uuid) to authenticated;

-- On signup: a profile and the user's private personal ledger.
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name)
  values (new.id, coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(new.email, '@', 1), ''),
    'User'));
  insert into ledgers (kind, owner_id) values ('personal', new.id);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Display names for household co-members only; the profiles table itself stays self-only.
-- Runs with the owner's rights on purpose and filters on auth.uid().
create view household_member_names as
  select other.household_id, other.user_id, p.display_name
  from household_members me
  join household_members other on other.household_id = me.household_id
  join profiles p on p.id = other.user_id
  where me.user_id = auth.uid();

-- Row-level security
alter table profiles enable row level security;
alter table households enable row level security;
alter table household_members enable row level security;
alter table household_invites enable row level security;
alter table ledgers enable row level security;

create policy profiles_select_self on profiles for select using (id = auth.uid());
create policy profiles_update_self on profiles for update using (id = auth.uid()) with check (id = auth.uid());
create policy households_select_member on households for select using (is_household_member(id));
create policy members_select_member on household_members for select using (is_household_member(household_id));
create policy invites_select_owner on household_invites for select using (is_household_owner(household_id));
create policy ledgers_select on ledgers for select using (can_read_ledger(id));

-- Table privileges are stated here rather than inherited: a project whose default grants differ
-- from Supabase's (or that later changes them) gets exactly these and nothing more. Row-level
-- security then narrows each privilege to the rows the policies above allow.
-- Clients never write the structural tables directly; membership, invites and ledger
-- creation go through security-definer RPCs added in later migrations.
revoke all on profiles, households, household_members, household_invites, ledgers, household_member_names
  from anon, authenticated;
grant select on profiles, households, household_members, household_invites, ledgers, household_member_names
  to authenticated;
-- A profile's id never changes; only these settings do.
grant update (display_name, locale, timezone, reminder_time, reminders_enabled, reminder_email, reminder_push)
  on profiles to authenticated;
