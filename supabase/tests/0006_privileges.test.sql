-- Table privileges are granted explicitly by the migrations, never inherited from a platform's
-- default grants. These tests pin exactly what each client role holds; row-level security then
-- narrows every privilege to the allowed rows (the other test files cover that).
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);

-- Every public relation is listed here, so a new table cannot arrive without a decision.
select tables_are('public', array[
  'profiles', 'households', 'household_members', 'household_invites', 'ledgers',
  'months', 'income_lines', 'verdicts', 'plan_items', 'expenses', 'transfers',
  'savings_sectors', 'sector_entries', 'month_closes', 'push_subscriptions', 'reminder_log'
], 'the public tables are the ones whose privileges are pinned below');
select views_are('public', array['household_member_names', 'transfer_view', 'sector_balances'],
  'the public views are the ones whose privileges are pinned below');

-- Structural tables: read-only for clients; writes go through security-definer RPCs.
select table_privs_are('public', 'profiles', 'authenticated', array['SELECT'], 'profiles: select only at table level');
select column_privs_are('public', 'profiles', 'display_name', 'authenticated', array['SELECT', 'UPDATE'],
  'profiles: a setting column is updatable');
select column_privs_are('public', 'profiles', 'id', 'authenticated', array['SELECT'], 'profiles: id is not updatable');
select table_privs_are('public', 'households', 'authenticated', array['SELECT'], 'households: select only');
select table_privs_are('public', 'household_members', 'authenticated', array['SELECT'], 'household_members: select only');
select table_privs_are('public', 'household_invites', 'authenticated', array['SELECT'], 'household_invites: select only');
select table_privs_are('public', 'ledgers', 'authenticated', array['SELECT'], 'ledgers: select only');
select table_privs_are('public', 'household_member_names', 'authenticated', array['SELECT'], 'household_member_names: select only');

-- Budget tables: full CRUD under the policies; a ledger move is refused by a trigger (0002 tests).
select table_privs_are('public', 'months', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'], 'months: crud');
select table_privs_are('public', 'income_lines', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'], 'income_lines: crud');
select table_privs_are('public', 'verdicts', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'], 'verdicts: crud');
select table_privs_are('public', 'plan_items', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'], 'plan_items: crud');
select table_privs_are('public', 'expenses', 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'], 'expenses: crud');
select table_privs_are('public', 'transfers', 'authenticated', array['SELECT', 'INSERT', 'DELETE'], 'transfers: no update');
select table_privs_are('public', 'transfer_view', 'authenticated', array['SELECT'], 'transfer_view: select only');

-- Savings: update is column-level only, and the table-level grants do not widen it.
select table_privs_are('public', 'savings_sectors', 'authenticated', array['SELECT', 'INSERT', 'DELETE'],
  'savings_sectors: no table-level update');
select column_privs_are('public', 'savings_sectors', 'name', 'authenticated', array['SELECT', 'INSERT', 'UPDATE'],
  'savings_sectors: name is updatable');
select column_privs_are('public', 'savings_sectors', 'ledger_id', 'authenticated', array['SELECT', 'INSERT'],
  'savings_sectors: ledger_id is not updatable');
select column_privs_are('public', 'savings_sectors', 'split_percent', 'authenticated', array['SELECT', 'INSERT'],
  'savings_sectors: split_percent only through set_sector_splits');
select table_privs_are('public', 'sector_entries', 'authenticated', array['SELECT', 'INSERT', 'DELETE'],
  'sector_entries: no table-level update');
select column_privs_are('public', 'sector_entries', 'amount', 'authenticated', array['SELECT', 'INSERT', 'UPDATE'],
  'sector_entries: amount is updatable');
select column_privs_are('public', 'sector_entries', 'sector_id', 'authenticated', array['SELECT', 'INSERT'],
  'sector_entries: sector_id is not updatable');
select table_privs_are('public', 'month_closes', 'authenticated', array['SELECT'], 'month_closes: select only');
select table_privs_are('public', 'sector_balances', 'authenticated', array['SELECT'], 'sector_balances: select only');

-- Reminders.
select table_privs_are('public', 'push_subscriptions', 'authenticated', array['SELECT', 'DELETE'],
  'push_subscriptions: read and delete own; save through the RPC');
select table_privs_are('public', 'reminder_log', 'authenticated', array[]::text[], 'reminder_log: nothing for clients');
select ok(has_table_privilege('service_role', 'public.push_subscriptions', 'SELECT')
  and has_table_privilege('service_role', 'public.push_subscriptions', 'DELETE'),
  'the reminder function (service_role) can read and prune subscriptions');

-- Signed-out visitors hold nothing on any public table or view.
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'v')
             and has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')), 0,
  'anon holds no privilege on any public relation');
select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'v')
             and has_table_privilege('authenticated', c.oid, 'TRUNCATE, REFERENCES, TRIGGER')), 0,
  'authenticated holds no truncate, references or trigger privilege');
select is((select count(*)::int from pg_attribute a join pg_class c on c.oid = a.attrelid
           join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'v') and a.attnum > 0 and not a.attisdropped
             and has_column_privilege('anon', c.oid, a.attnum, 'SELECT, INSERT, UPDATE, REFERENCES')), 0,
  'anon holds no column privilege either');

select * from finish();
rollback;
