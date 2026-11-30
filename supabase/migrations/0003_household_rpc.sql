-- Household membership RPCs. Clients cannot write the structural tables (0001), so creating a
-- household, inviting, accepting, removing and leaving all go through these security-definer
-- functions. Each one derives the caller from auth.uid() and never trusts a user id argument
-- except as the target of an owner action.

-- Ownership passes to the earliest-joined partner, so membership needs a join time.
alter table household_members add column joined_at timestamptz not null default now();

create function create_household(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  h uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if nullif(btrim(p_name), '') is null then raise exception 'household name is required' using errcode = '22023'; end if;
  if exists (select 1 from public.household_members where user_id = uid and role = 'partner') then
    raise exception 'already a partner in a household' using errcode = '23505';
  end if;
  insert into public.households (name, owner_id) values (btrim(p_name), uid) returning id into h;
  insert into public.household_members (household_id, user_id, role) values (h, uid, 'partner');
  insert into public.ledgers (kind, household_id) values ('household', h);
  return h;
end;
$$;

create function create_invite(p_household uuid, p_role text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  tok text;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_role not in ('partner', 'viewer') then raise exception 'invalid role' using errcode = '22023'; end if;
  if not exists (select 1 from public.households where id = p_household and owner_id = auth.uid()) then
    raise exception 'only the household owner can invite' using errcode = '42501';
  end if;
  -- 24 random bytes as URL-safe base64 (Postgres has no base64url encoding).
  tok := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  insert into public.household_invites (household_id, role, token, expires_at)
  values (p_household, p_role, tok, now() + interval '7 days');
  return tok;
end;
$$;

create function accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  inv public.household_invites;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  -- Lock the invite so two concurrent accepts cannot both succeed.
  select * into inv from public.household_invites
  where token = p_token and accepted_by is null and expires_at > now()
  for update;
  if not found then raise exception 'invite is invalid, expired or already used' using errcode = 'P0002'; end if;
  if exists (select 1 from public.household_members where household_id = inv.household_id and user_id = uid) then
    raise exception 'already a member of this household' using errcode = '23505';
  end if;
  if inv.role = 'partner' and exists (select 1 from public.household_members where user_id = uid and role = 'partner') then
    raise exception 'already a partner in a household' using errcode = '23505';
  end if;
  insert into public.household_members (household_id, user_id, role) values (inv.household_id, uid, inv.role);
  update public.household_invites set accepted_by = uid where id = inv.id;
  return inv.household_id;
end;
$$;

create function remove_member(p_household uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not exists (select 1 from public.households where id = p_household and owner_id = auth.uid()) then
    raise exception 'only the household owner can remove members' using errcode = '42501';
  end if;
  if p_user = auth.uid() then raise exception 'the owner cannot remove themselves; leave instead' using errcode = '22023'; end if;
  delete from public.household_members where household_id = p_household and user_id = p_user;
  if not found then raise exception 'not a member of this household' using errcode = 'P0002'; end if;
end;
$$;

create function leave_household(p_household uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  h public.households;
  next_owner uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  -- Lock the household so concurrent leaves serialise.
  select * into h from public.households where id = p_household for update;
  if not found or not exists (select 1 from public.household_members where household_id = p_household and user_id = uid) then
    raise exception 'not a member of this household' using errcode = 'P0002';
  end if;

  if h.owner_id = uid then
    select user_id into next_owner from public.household_members
    where household_id = p_household and user_id <> uid and role = 'partner'
    order by joined_at, user_id limit 1;
    if next_owner is null and exists (select 1 from public.household_members where household_id = p_household and user_id <> uid) then
      raise exception 'remove the remaining members before the last partner leaves' using errcode = '22023';
    end if;
    if next_owner is not null then
      update public.households set owner_id = next_owner where id = p_household;
    end if;
  end if;

  delete from public.household_members where household_id = p_household and user_id = uid;
  -- Last member out: the household cascades to its ledger, budget rows and invites.
  if not exists (select 1 from public.household_members where household_id = p_household) then
    delete from public.households where id = p_household;
  end if;
end;
$$;

revoke all on function create_household(text), create_invite(uuid, text), accept_invite(text),
  remove_member(uuid, uuid), leave_household(uuid) from public, anon;
grant execute on function create_household(text), create_invite(uuid, text), accept_invite(text),
  remove_member(uuid, uuid), leave_household(uuid) to authenticated;
