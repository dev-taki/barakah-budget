# Barakah Budget v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship v1 of a Bangla-first, open-source household budgeting PWA that applies an Islamic Need/Want check, with shared household and private personal ledgers, savings sectors and daily reminders, self-hostable on Supabase without a terminal.

**Architecture:** A static React + Vite PWA talks directly to Supabase. All authorization lives in Postgres Row Level Security and a few `security definer` RPC functions; there is no app server. Pure budget logic (classification, status numbers, allocation) lives in `src/domain/` as framework-free TypeScript. Reminders are selected by a SQL function and sent by one Edge Function on a pg_cron schedule.

**Tech Stack:** pnpm, React 18, Vite, TypeScript (strict), Tailwind, shadcn/ui, TanStack Query, React Router, i18next, vite-plugin-pwa, supabase-js v2, Vitest + Testing Library, Supabase CLI (local dev only) with pgTAP, Deno Edge Function with `web-push` and the Resend HTTP API.

**Spec:** `docs/specs/2026-11-30-barakah-budget-design.md` (approved 2026-11-30). Read it before any task.

## Global Constraints

- Bangla (`bn`) is the default locale, English (`en`) secondary. No user-facing string is hardcoded; every string goes through i18next keys in `src/i18n/bn.json` and `src/i18n/en.json`.
- Tone is a supportive friend. The app warns, never blocks a purchase, never shames.
- Currency BDT (`৳`), amounts stored as `numeric(12,2)`. Default timezone `Asia/Dhaka`.
- Every classification question, tier and suggestion shows its source, or is labelled "your rule" / "suggestion, not a ruling". No financial product is labelled halal/haram.
- A personal ledger is readable and writable only by its owner. Spouses, viewers and other users can never read it. Enforced by RLS, tested in pgTAP.
- Roles: `partner` (read/write household), `viewer` (read-only household, no reminders). No admin role.
- A user is `partner` in at most one household; viewer memberships do not count.
- Budget month = calendar month, keyed by its first day (`YYYY-MM-01`) in the user's timezone.
- Self-host needs no terminal: one `release/setup.sql`, a browser setup page for VAPID keys, a one-click static deploy.
- No public sign-up on a hosted instance in v1.
- Identical code for self-host and our cloud.

## Review Focus

1. **Month boundary in Dhaka time** — an expense entered at 23:30 on 30 November in `Asia/Dhaka` belongs to November, even though it is 17:30 UTC; one entered at 00:30 on 1 December belongs to December. Pinned in Task 4 (`monthKey`) and Task 9 (expense date stored as a local `date`).
2. **Bangla digits and separators in amounts** — `৩৫০০`, `3,500`, `৩,৫০০.৫০` all parse; empty, negative or non-numeric input is rejected with a message, never stored as `NaN`. Pinned in Task 4 (`parseAmount`).
3. **Same item typed differently** — `" চাল "`, `"চাল"` and `"চাল  "` share one verdict; Latin case differences (`"Rice"`/`"rice"`) share one. Different scripts (`চাল` vs `chal`) do not merge. Pinned in Task 4 (`normalizeItemKey`).
4. **Over-budget and zero-income months** — income 0 or spending above income shows negative numbers and the Want checks fail gracefully; nothing divides by zero or crashes. Pinned in Task 5.
5. **A removed or departed partner with the app still open** — their next query returns nothing from the household and no write succeeds. Pinned in Task 6 (pgTAP).

---

## File Structure

```
barakah-budget/
  package.json, vite.config.ts, tsconfig.json, tailwind.config.ts, index.html, .env.example
  supabase/
    config.toml
    migrations/
      0001_core.sql            profiles, households, members, invites, ledgers, RLS helpers
      0002_budget.sql          months, income_lines, verdicts, plan_items, expenses, transfers
      0003_household_rpc.sql   create/invite/accept/remove/leave functions
      0004_savings.sql         savings_sectors, sector_entries, month_closes, default sectors
      0005_reminders.sql       push_subscriptions, reminder_log, due_reminders(), cron
    tests/                     pgTAP, one file per migration
    functions/send-reminders/index.ts
  src/
    main.tsx, App.tsx, routes.tsx
    lib/supabase.ts, lib/queryClient.ts
    i18n/index.ts, bn.json, en.json
    domain/                    pure TS + *.test.ts beside each file
      amount.ts  itemKey.ts  month.ts  classify.ts  status.ts  savings.ts  sources.ts
    features/
      auth/        SignIn.tsx, AuthGate.tsx
      household/   Onboarding.tsx, HouseholdSettings.tsx, api.ts
      ledger/      LedgerLayout.tsx, StatusHeader.tsx, IncomeEditor.tsx, api.ts
      plan/        PlanPage.tsx, ClassifyDialog.tsx, SourcesSheet.tsx, api.ts
      expenses/    ExpensesPage.tsx, ExpenseForm.tsx, TransferForm.tsx, api.ts
      savings/     SavingsPage.tsx, MonthCloseDialog.tsx, api.ts
      settings/    ReminderSettings.tsx, push.ts
      setup/       SetupPage.tsx
      legal/       PrivacyPage.tsx
  public/sw-push.js
  scripts/build-setup-sql.mjs
  release/setup.sql            generated, committed per release
  docs/self-host.md
```

`src/domain/` never imports React or Supabase. Feature folders own their own `api.ts` (TanStack Query hooks over supabase-js).

---

### Task 1: Project scaffold with Bangla i18n

**Files:**
- Create: everything at repo root listed above except `supabase/` and `src/features/*`; `src/App.tsx`, `src/i18n/*`, `src/lib/supabase.ts`
- Test: `src/App.test.tsx`

**Interfaces:**
- Produces: `supabase: SupabaseClient` from `src/lib/supabase.ts`, built from `import.meta.env.VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; `i18n` initialised with `lng: 'bn'`, `fallbackLng: 'en'`; scripts `pnpm dev`, `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`.

- [ ] **Step 1:** `git init`; create the Vite React-TS app with pnpm; add Tailwind, shadcn/ui (init with the `new-york` style), Vitest + jsdom + Testing Library, ESLint, i18next + react-i18next, supabase-js, TanStack Query, React Router. Add `.env.example` with the two `VITE_` keys.
- [ ] **Step 2: Write the failing test** `src/App.test.tsx`: `it('renders the app name in Bangla by default')` — render `<App />`, expect `screen.getByText('বরকত বাজেট')`.
- [ ] **Step 3:** Run `pnpm test src/App.test.tsx` — expect FAIL (text not found).
- [ ] **Step 4:** Add key `app.name` = `"বরকত বাজেট"` (bn) / `"Barakah Budget"` (en); render it in `App`.
- [ ] **Step 5:** Run `pnpm test`, `pnpm lint`, `pnpm typecheck` — all pass.
- [ ] **Step 6:** Commit `chore: scaffold Vite React PWA with Bangla i18n`.

---

### Task 2: Core schema and personal-ledger privacy

**Files:**
- Create: `supabase/config.toml` (via `supabase init`), `supabase/migrations/0001_core.sql`, `supabase/tests/0001_core.test.sql`

**Interfaces:**
- Produces tables:
  - `profiles(id uuid pk references auth.users, display_name text, locale text default 'bn', timezone text default 'Asia/Dhaka', reminder_time time default '21:00', reminders_enabled bool default true, reminder_email bool default true, reminder_push bool default false)`
  - `households(id uuid pk, name text, owner_id uuid references profiles)`
  - `household_members(household_id, user_id, role text check (role in ('partner','viewer')), primary key(household_id, user_id))` plus `unique index one_partner_household on household_members(user_id) where role = 'partner'`
  - `household_invites(id uuid pk, household_id, role, token text unique, expires_at timestamptz, accepted_by uuid null)`
  - `ledgers(id uuid pk, kind text check (kind in ('household','personal')), household_id uuid null unique, owner_id uuid null unique, check ((kind='household') = (household_id is not null) and (kind='personal') = (owner_id is not null)))`
- Produces SQL helpers (`security definer`, `stable`): `can_read_ledger(l uuid) returns boolean`, `can_write_ledger(l uuid) returns boolean`. Personal: `owner_id = auth.uid()` for both. Household: read = any member; write = `partner`.
- Produces trigger on `auth.users` insert: create `profiles` row (display name from metadata or email prefix) and the user's personal `ledgers` row.

- [ ] **Step 1: Write the failing pgTAP tests** in `0001_core.test.sql`, using helper users `wife`, `husband`, `viewer`, `stranger` created with `tests.create_supabase_user` (supabase test helpers) or direct inserts into `auth.users`:
  - `wife` sees her personal ledger row: `select count(*) from ledgers where kind='personal'` as wife = 1.
  - `husband` (partner in the same household) sees 0 personal ledgers other than his own.
  - `viewer` and `stranger` see 0 of wife's personal ledger.
  - `can_write_ledger(<household ledger>)` is true for wife and husband, false for viewer.
  - Inserting a second `partner` membership for wife in another household raises `unique_violation`.
  - Inserting wife as `viewer` in a second household succeeds.
- [ ] **Step 2:** `supabase start` (Docker; on an 8 GB machine stop other heavy processes first), then `supabase test db` — expect FAIL (relations missing).
- [ ] **Step 3:** Write `0001_core.sql`: tables, index, helpers, trigger, `enable row level security` on every table, policies using the helpers (members read own household rows; `profiles` readable by self and by members of a shared household for `display_name` only — expose via a `household_member_names` view rather than opening the table).
- [ ] **Step 4:** `supabase db reset && supabase test db` — all pass.
- [ ] **Step 5:** Commit `feat(db): core schema with RLS-enforced private ledgers`.

---

### Task 3: Budget schema

**Files:**
- Create: `supabase/migrations/0002_budget.sql`, `supabase/tests/0002_budget.test.sql`

**Interfaces:**
- Consumes: `can_read_ledger`, `can_write_ledger` (Task 2).
- Produces tables (each with `ledger_id uuid references ledgers` and RLS: select via `can_read_ledger`, insert/update/delete via `can_write_ledger`):
  - `months(ledger_id, month date check (extract(day from month)=1), saving_goal numeric(12,2) default 0, primary key(ledger_id, month))`
  - `income_lines(id, ledger_id, month, label text, amount numeric(12,2) check (amount >= 0), kind text check (kind in ('exact','average')))`
  - `verdicts(ledger_id, item_key text, tier text check (tier in ('necessity','need','want')), answers jsonb, override_reason text null, updated_at, primary key(ledger_id, item_key))`
  - `plan_items(id, ledger_id, month, name, item_key, quantity numeric check (quantity > 0), unit_price numeric(12,2) check (unit_price >= 0), tier, excess bool default false, created_by uuid default auth.uid())`
  - `expenses(id, ledger_id, spent_on date, name, item_key, amount numeric(12,2) check (amount > 0), payment_method text check (payment_method in ('cash','bkash','nagad','bank','card')), plan_item_id uuid null references plan_items on delete set null, tier, created_by uuid default auth.uid(), created_at)`
  - `transfers(id, from_ledger_id, to_ledger_id, amount numeric(12,2) check (amount > 0), transferred_on date, created_by default auth.uid(), check (from_ledger_id <> to_ledger_id))` — select if `can_read_ledger` of either side; insert only if `can_write_ledger(from)` and `can_write_ledger(to)` (so only the owner of the personal side, who is also a partner, can create one).
- Produces view `transfer_view(id, ledger_id, direction 'in'|'out', counterpart_name, amount, transferred_on)` — one row per side the caller can read; counterpart name is the personal ledger owner's display name, never the personal ledger's other data.

- [ ] **Step 1: Write the failing pgTAP tests:**
  - wife inserts a `plan_items` row in her personal ledger; husband selects 0 rows from it.
  - husband inserts an expense into the household ledger; wife selects it; viewer selects it; viewer insert raises `42501` (insufficient privilege / RLS).
  - wife transfers ৳2000 from personal to household; husband sees exactly one `transfer_view` row with `direction='in'`, `amount=2000`, `counterpart_name` = wife's display name, and still 0 rows of her personal `expenses`.
  - husband cannot insert a transfer from wife's personal ledger (RLS violation).
  - `months` rejects `2026-11-15`.
- [ ] **Step 2:** `supabase test db` — FAIL.
- [ ] **Step 3:** Write `0002_budget.sql`.
- [ ] **Step 4:** `supabase db reset && supabase test db` — PASS.
- [ ] **Step 5:** Commit `feat(db): budget tables, transfers and their privacy rules`.

---

### Task 4: Domain — amounts, item keys, months, classification

**Files:**
- Create: `src/domain/amount.ts`, `itemKey.ts`, `month.ts`, `classify.ts`, `sources.ts`, each with a `*.test.ts`

**Interfaces:**
- Produces:
  - `parseAmount(input: string): { ok: true; value: number } | { ok: false; error: 'empty' | 'invalid' | 'negative' }` — maps Bangla digits `০–৯` to ASCII, strips `,` `৳` and spaces, allows one decimal point, rounds to 2 places.
  - `formatTaka(value: number, locale: 'bn' | 'en'): string` — `Intl.NumberFormat` with `bn-BD` / `en-BD`, prefixed `৳`.
  - `normalizeItemKey(name: string): string` — NFC, trim, collapse internal whitespace to one space, `toLocaleLowerCase('en')`.
  - `monthKey(at: Date, timeZone: string): string` (`YYYY-MM-01`) and `localDate(at: Date, timeZone: string): string` (`YYYY-MM-DD`) via `Intl.DateTimeFormat(..., { timeZone })`.
  - `type Tier = 'necessity' | 'need' | 'want'`
  - `type Answers = { halal: boolean; risk?: boolean; hardship?: boolean; excess?: boolean }`
  - `classify(a: Answers): { status: 'not_halal' } | { status: 'needs_answer'; next: 'risk' | 'hardship' | 'excess' } | { status: 'classified'; tier: Tier; excess: boolean }` — the excess question is asked last for every tier (spec: shown for every tier, never blocks).
  - `QUESTION_SOURCES: Record<'halal' | 'risk' | 'hardship' | 'want' | 'excess' | 'affordTwice' | 'order', { i18nKey: string; citation: string; url?: string; isOwnRule?: boolean }>` in `sources.ts`, with citations copied verbatim from the spec's Sources section; `affordTwice` has `isOwnRule: true` and no citation.

- [ ] **Step 1: Write the failing tests:**
  - `parseAmount('৩৫০০')` → `3500`; `'3,500'` → `3500`; `'৩,৫০০.৫০'` → `3500.5`; `''` → `empty`; `'-20'` → `negative`; `'abc'` → `invalid`; `'1.2.3'` → `invalid`.
  - `normalizeItemKey(' চাল ')`, `'চাল'`, `'চাল  '` all equal `'চাল'`; `'Rice'` equals `'rice'`; `'চাল' !== normalizeItemKey('chal')`.
  - `monthKey(new Date('2026-11-30T17:30:00Z'), 'Asia/Dhaka')` → `'2026-11-01'`; `new Date('2026-11-30T18:30:00Z')` → `'2026-12-01'`.
  - `classify({ halal: false })` → `not_halal`; `{ halal: true }` → `needs_answer/risk`; `{ halal: true, risk: true }` → `needs_answer/excess`; `{ halal: true, risk: true, excess: false }` → `necessity`, `excess: false`; `{ halal: true, risk: false }` → `needs_answer/hardship`; `{ halal: true, risk: false, hardship: true, excess: true }` → `need`, `excess: true`; `{ halal: true, risk: false, hardship: false, excess: false }` → `want`.
- [ ] **Step 2:** `pnpm test src/domain` — FAIL.
- [ ] **Step 3:** Implement the five files.
- [ ] **Step 4:** `pnpm test src/domain` — PASS.
- [ ] **Step 5:** Commit `feat(domain): amounts, item keys, months and the Need/Want classifier`.

---

### Task 5: Domain — ledger status and Want checks

**Files:**
- Create: `src/domain/status.ts`, `src/domain/status.test.ts`

**Interfaces:**
- Consumes: `Tier` (Task 4).
- Produces:
  - `type StatusInput = { incomeLines: number[]; transfersIn: number[]; transfersOut: number[]; plannedTotals: number[]; expenses: number[]; savingGoal: number }`
  - `type LedgerStatus = { income: number; plannedLeft: number; spent: number; availableNow: number; saved: number; savingGoal: number }` with the spec's formulas: `income = Σincome + Σin − Σout`; `plannedLeft = income − Σplanned − savingGoal`; `spent = Σexpenses`; `availableNow = income − spent − savingGoal`; `saved = income − spent`.
  - `computeStatus(i: StatusInput): LedgerStatus`
  - `previewAdd(i: StatusInput, add: { kind: 'plan' | 'expense'; amount: number }): LedgerStatus`
  - `wantChecks(itemTotal: number, s: LedgerStatus): { affordTwice: boolean; fullAmountNow: boolean }` — `2 * itemTotal <= s.plannedLeft`, `itemTotal <= s.availableNow`.
  - `goalShortfall(after: LedgerStatus): number` — `max(0, after.savingGoal − after.saved)`, used for the "puts you ৳X behind your saving goal" copy.
  - `suggestSavingGoal(pastSaved: number[]): number | null` — mean of the last up to 3 months' `saved`, floored to the nearest ৳500, ignoring negatives; `null` with no history (spec: "the app suggests one once there is history").

- [ ] **Step 1: Write the failing tests:**
  - income lines `[30000, 20000]`, in `[2000]`, out `[]`, planned `[20000, 9600]`, expenses `[15000]`, goal `8000` → `income 52000, plannedLeft 14400, spent 15000, availableNow 29000, saved 37000`.
  - `wantChecks(3500, status)` with `plannedLeft 14400` → `affordTwice true`; with `plannedLeft 6000` → `false`.
  - zero income, expenses `[500]`, goal `0` → `availableNow -500`, `wantChecks(100, s)` both `false`, no `NaN` anywhere.
  - `previewAdd(..., { kind: 'expense', amount: 3500 })` lowers `availableNow` and `saved` by 3500 and leaves `plannedLeft` unchanged; `kind: 'plan'` lowers only `plannedLeft`.
  - `suggestSavingGoal([8200, 9900, -300, 7600])` → uses the last three (`9900, -300→ignored, 7600`) → mean 8750 → `8500`; `suggestSavingGoal([])` → `null`.
- [ ] **Step 2:** `pnpm test src/domain/status.test.ts` — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run — PASS.
- [ ] **Step 5:** Commit `feat(domain): ledger status and Want affordability checks`.

---

### Task 6: Household membership functions

**Files:**
- Create: `supabase/migrations/0003_household_rpc.sql`, `supabase/tests/0003_household_rpc.test.sql`

**Interfaces:**
- Consumes: Task 2 tables.
- Produces `security definer` functions, all using `auth.uid()`:
  - `create_household(p_name text) returns uuid` — creates household with caller as owner and `partner`, plus its household ledger. Raises if caller is already a partner elsewhere.
  - `create_invite(p_household uuid, p_role text) returns text` — owner only; random token (`encode(gen_random_bytes(24),'base64url')`-style), expires in 7 days.
  - `accept_invite(p_token text) returns uuid` — unexpired, unaccepted; inserts membership; returns household id.
  - `remove_member(p_household uuid, p_user uuid) returns void` — owner only, cannot remove self.
  - `leave_household(p_household uuid) returns void` — deletes caller's membership; if caller was owner and a partner remains, ownership passes to the earliest-joined remaining partner; if no members remain, the household and its ledger are deleted.
- Entries logged by a departed member stay (no cascade on `created_by`).

- [ ] **Step 1: Write the failing pgTAP tests:**
  - wife `create_household('আমাদের সংসার')`; wife `create_invite(h,'partner')`; husband `accept_invite(token)` → husband `can_write_ledger(household ledger)` true.
  - an expired token and a reused token both raise.
  - husband calling `create_invite` raises (not owner).
  - wife `remove_member(h, husband)` → as husband, `select count(*) from expenses where ledger_id = <household>` = 0 and an insert raises; the expense husband logged earlier is still visible to wife with `created_by = husband`.
  - wife `leave_household(h)` while husband is partner → husband becomes `owner_id`.
- [ ] **Step 2:** `supabase test db` — FAIL.
- [ ] **Step 3:** Implement the functions; `revoke all ... from public; grant execute ... to authenticated`.
- [ ] **Step 4:** `supabase db reset && supabase test db` — PASS.
- [ ] **Step 5:** Commit `feat(db): household invites, removal and leaving`.

---

### Task 7: Sign-in, onboarding and household settings UI

**Files:**
- Create: `src/features/auth/SignIn.tsx`, `AuthGate.tsx`, `src/features/household/Onboarding.tsx`, `HouseholdSettings.tsx`, `api.ts`, `src/routes.tsx`
- Test: `src/features/household/Onboarding.test.tsx`

**Interfaces:**
- Consumes: Task 6 RPCs, `supabase` (Task 1).
- Produces: routes `/signin`, `/onboarding`, `/invite/:token`, `/settings/household`, and `/` → `/ledger/household` (Task 8). Hook `useMyHousehold(): { household: { id; name; ownerId; ledgerId } | null; role: 'partner' | 'viewer' | null }`.
- Sign-in: email one-time link (`signInWithOtp`) and Google (`signInWithOAuth`). No passwords. *(Email OTP is the builder's choice of "email" auth; it avoids password storage and reset flows.)*

- [ ] **Step 1: Write the failing test:** with the API module mocked, `Onboarding` with no household shows the two choices "নতুন সংসার শুরু করুন" and "আমন্ত্রণ লিংক আছে"; submitting a name calls `create_household` with that name.
- [ ] **Step 2:** `pnpm test src/features/household` — FAIL.
- [ ] **Step 3:** Implement the screens; `AuthGate` redirects signed-out users to `/signin` and users with no partner household to `/onboarding`; `/invite/:token` calls `accept_invite` after sign-in; settings lists members with roles, lets the owner create partner/viewer invite links (copy + share sheet), remove members, and anyone leave (confirm dialog).
- [ ] **Step 4:** `pnpm test` — PASS. Manual: `pnpm dev` against local Supabase, sign in as two users (Inbucket at the local Supabase mail UI), create and accept an invite.
- [ ] **Step 5:** Commit `feat: sign-in, onboarding and household members`.

---

### Task 8: Ledger shell, status header, income and saving goal

**Files:**
- Create: `src/features/ledger/LedgerLayout.tsx`, `StatusHeader.tsx`, `IncomeEditor.tsx`, `api.ts`
- Test: `src/features/ledger/StatusHeader.test.tsx`

**Interfaces:**
- Consumes: `computeStatus`, `formatTaka`, `monthKey` (Tasks 4–5); tables from Task 3.
- Produces: routes `/ledger/household/*` and `/ledger/personal/*` with tabs "সংসার" and "আমার হিসাব 🔒", a month switcher, and sub-routes `plan`, `expenses`, `savings`, `income`. Hook `useLedgerStatus(ledgerId: string, month: string): { status: LedgerStatus; input: StatusInput }` that later tasks reuse for previews.
- When a month row does not exist, opening it copies the previous month's income lines and saving goal (upsert on first open).

- [ ] **Step 1: Write the failing test:** `StatusHeader` given a `LedgerStatus` renders the five labels in Bangla with `formatTaka` values (e.g. `৳৫২,০০০`), and renders "জমানোর লক্ষ্য থেকে ৳X পিছিয়ে" when `goalShortfall > 0`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement layout, header, income editor (add/edit/delete lines, exact vs average toggle, amounts through `parseAmount`), saving-goal field with a "পরামর্শ: ৳X" chip from `suggestSavingGoal`, and a language switch (বাংলা / English) in the header menu that writes `profiles.locale`.
- [ ] **Step 4:** `pnpm test` — PASS. Manual: switch between household and personal tabs as wife; confirm husband's session never shows wife's personal numbers.
- [ ] **Step 5:** Commit `feat: ledger shell with always-visible status`.

---

### Task 9: Monthly plan with the Need/Want check

**Files:**
- Create: `src/features/plan/PlanPage.tsx`, `ClassifyDialog.tsx`, `SourcesSheet.tsx`, `api.ts`
- Test: `src/features/plan/ClassifyDialog.test.tsx`

**Interfaces:**
- Consumes: `classify`, `wantChecks`, `previewAdd`, `goalShortfall`, `normalizeItemKey`, `QUESTION_SOURCES`; `verdicts`, `plan_items`.
- Produces: `<ClassifyDialog ledgerId itemName itemTotal input onDone={(r: { tier: Tier; excess: boolean; answers: Answers; overrideReason?: string }) => void} />`, reused by Task 10. It reads the stored verdict for `normalizeItemKey(itemName)`; if present it skips the questions and shows the tier with a "আবার যাচাই করুন" link.
- Plan list is grouped and ordered: জরুরি → প্রয়োজনীয় → জমানোর লক্ষ্য (the saving goal as a row) → শখের.

- [ ] **Step 1: Write the failing tests** for `ClassifyDialog`:
  - answering halal yes → risk no → hardship no → excess no shows "শখের" and both Want checks; with `plannedLeft` below twice the total it shows the "দুইবার কেনার সামর্থ্য নেই" warning labelled "আপনার নিজের নিয়ম", and the confirm button stays enabled.
  - answering halal no shows the gentle not-halal message and no tier, and `onDone` is not called.
  - choosing "রায় বদলান" requires a non-empty reason before confirming; `onDone` receives `overrideReason`.
  - with an existing verdict for `"চাল"` and item name `" চাল "`, no question is shown.
  - tapping the info icon on the risk question shows the al-Ghazali/al-Shatibi citation from `QUESTION_SOURCES.risk`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement the dialog (upserts `verdicts` on confirm), the sources sheet, and the plan page (add item: name, quantity, unit price → dialog → insert `plan_items`; edit/delete; preview line "যোগ করলে বাকি থাকবে ৳X" from `previewAdd`).
- [ ] **Step 4:** `pnpm test` — PASS. Manual: add the spec's headphone example and compare with the spec sketch.
- [ ] **Step 5:** Commit `feat: monthly plan with the Islamic Need/Want check`.

---

### Task 10: Daily expenses and transfers

**Files:**
- Create: `src/features/expenses/ExpensesPage.tsx`, `ExpenseForm.tsx`, `TransferForm.tsx`, `api.ts`
- Test: `src/features/expenses/ExpenseForm.test.tsx`

**Interfaces:**
- Consumes: `ClassifyDialog` (Task 9), `localDate`, `parseAmount`, `previewAdd`; `expenses`, `transfers`, `transfer_view`.
- Expense form: amount, item name, date (default `localDate(now, profile.timezone)`), payment method chips নগদ / bKash / Nagad / ব্যাংক / কার্ড, optional plan item picker (this month's items). Linked → takes the plan item's tier, no dialog. Unlinked → `ClassifyDialog`.
- Expense list shows who logged each entry (from `household_member_names`).
- Transfer form, shown to partners only: direction (আমার হিসাব → সংসার or সংসার → আমার হিসাব), amount, date.

- [ ] **Step 1: Write the failing tests:**
  - selecting a plan item and saving does not open the classify dialog and inserts with that item's tier and `plan_item_id`.
  - an unlinked new item opens the dialog.
  - the default date for a `now` of `2026-11-30T17:30:00Z` and timezone `Asia/Dhaka` is `2026-11-30`.
  - amount `৳০` is rejected with the parse error message.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `pnpm test` — PASS. Manual: wife transfers ৳2,000 to household; husband's household status income rises by 2,000 and shows "আপু থেকে ৳২,০০০"-style row with her display name; wife's personal status shows the transfer out and unchanged Spent.
- [ ] **Step 5:** Commit `feat: daily expenses with payment method, and ledger transfers`.

---

### Task 11: Savings sectors and month close

**Files:**
- Create: `supabase/migrations/0004_savings.sql`, `supabase/tests/0004_savings.test.sql`, `src/domain/savings.ts`, `src/domain/savings.test.ts`, `src/features/savings/SavingsPage.tsx`, `MonthCloseDialog.tsx`, `api.ts`

**Interfaces:**
- Produces tables (RLS via ledger helpers):
  - `savings_sectors(id, ledger_id, name text, kind text check (kind in ('emergency','sadaqah','investment','goal','custom','unallocated')), target_amount numeric(12,2) null, split_percent numeric(5,2) null, sort int)`
  - `sector_entries(id, sector_id, month date, amount numeric(12,2) check (amount <> 0), note text, created_by default auth.uid())` — positive deposit, negative withdrawal.
  - `month_closes(ledger_id, month, closed_at, primary key(ledger_id, month))`
  - Trigger on `ledgers` insert seeds: জরুরি তহবিল (emergency, 40%), সদকা (sadaqah, 10%), হালাল বিনিয়োগ (investment, 30%), লক্ষ্য (goal, 20%), অবণ্টিত (unallocated, no percent). *(Default percentages are my call, labelled "suggestion" in the UI; the spec fixes only the sector names.)*
  - View `sector_balances(sector_id, ledger_id, balance)`.
- Produces domain: `suggestAllocation(saved: number, sectors: { id: string; splitPercent: number | null; kind: string }[]): { sectorId: string; amount: number }[]` — whole taka per sector by percent, rounding remainder and any undistributed percent to the `unallocated` sector; `saved <= 0` returns `[]`.
- `emergencyTarget(avgMonthlySpent: number): { min: number; max: number }` → 3× and 6×.

- [ ] **Step 1: Write the failing tests:**
  - pgTAP: a new personal ledger has 5 sectors; husband cannot read wife's personal `sector_entries`.
  - Vitest: `suggestAllocation(10001, defaults)` → 4000 / 1000 / 3000 / 2000 / 1 unallocated (sum 10001); percents summing to 70% send 30% to unallocated; `suggestAllocation(-500, …)` → `[]`.
- [ ] **Step 2:** Run both suites — FAIL.
- [ ] **Step 3:** Implement migration, domain, savings page (balances, progress to target, edit split with live 100% check, add/rename/delete custom sectors, record withdrawal with note, "সুন্নাহ টেমপ্লেট" button that shows the ⅓ model from Sahih Muslim 2984 as an ideal with its citation, without changing splits unless confirmed), and `MonthCloseDialog` (opens on first visit after a month ends without a `month_closes` row; pre-filled from `suggestAllocation(status.saved)`; editable; inserts entries and the close row in one RPC `close_month(p_ledger uuid, p_month date, p_entries jsonb)` added to `0004_savings.sql`, which checks `can_write_ledger` and that no close row exists yet).
- [ ] **Step 4:** `supabase test db` and `pnpm test` — PASS.
- [ ] **Step 5:** Commit `feat: savings sectors with running balances and month close`.

---

### Task 12: Reminders

**Files:**
- Create: `supabase/migrations/0005_reminders.sql`, `supabase/tests/0005_reminders.test.sql`, `supabase/functions/send-reminders/index.ts`, `src/features/settings/ReminderSettings.tsx`, `push.ts`, `public/sw-push.js`
- Test: the pgTAP file

**Interfaces:**
- Produces tables: `push_subscriptions(id, user_id default auth.uid(), endpoint text unique, p256dh text, auth text)` (owner-only RLS); `reminder_log(user_id, local_date date, primary key(user_id, local_date))` (no client access).
- Produces `due_reminders(p_now timestamptz) returns table(user_id uuid, email text, locale text, logged_recently boolean, want_email boolean, want_push boolean)` — `security definer`, granted only to `service_role`. A user is due when `reminders_enabled`, their local time (`p_now at time zone timezone`) is at or past `reminder_time`, and no `reminder_log` row exists for their local date. Every user has a personal ledger, so a viewer-only user is still reminded about it; the message never contains amounts or any ledger content. `logged_recently` = this user is `created_by` on any expense or plan item created in the last 24 hours.
- Produces `mark_reminded(p_user uuid, p_local_date date)` (service role).
- Edge Function `send-reminders`: called by cron with the service role; for each due row sends email via Resend (`RESEND_API_KEY`, `REMINDER_FROM`) and/or web push via `web-push` (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`); then `mark_reminded`. Message copy (bn): logged → "আজ আর কিছু যোগ করার আছে?"; not logged → "আজ এখনো কিছু যোগ করা হয়নি।" English equivalents for `en`. Deletes a push subscription on HTTP 404/410.
- Cron: `select cron.schedule('send-reminders', '*/5 * * * *', $$ select net.http_post(url := (select decrypted_secret from vault.decrypted_secrets where name='project_url') || '/functions/v1/send-reminders', headers := jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='service_role_key'))) $$);`

- [ ] **Step 1: Write the failing pgTAP tests** with `p_now` fixed:
  - wife, timezone Asia/Dhaka, reminder 21:00: `p_now = '2026-11-30 14:59Z'` (20:59 Dhaka) → not due; `'2026-11-30 15:01Z'` → due.
  - after `mark_reminded(wife, '2026-11-30')` → not due again that day; due again the next day after 21:00.
  - husband logs an expense at 14:00Z; wife's row has `logged_recently = false`, husband's `true`.
  - `reminders_enabled = false` → never due.
  - an `authenticated` caller gets permission denied on `due_reminders`.
- [ ] **Step 2:** `supabase test db` — FAIL.
- [ ] **Step 3:** Implement migration, Edge Function, settings screen (time picker, timezone select defaulting to Asia/Dhaka, email and push toggles, on/off) and `push.ts` (`subscribeToPush(vapidPublicKey: string): Promise<PushSubscriptionJSON>` registering `sw-push.js`, storing the subscription; on iOS without standalone mode show the "Home Screen-এ যোগ করুন" hint).
- [ ] **Step 4:** `supabase test db` — PASS. Manual: `supabase functions serve send-reminders`, set your reminder 2 minutes ahead, invoke it, see the email in the local mail UI and a push notification in the browser.
- [ ] **Step 5:** Commit `feat: daily email and web push reminders`.

---

### Task 13: Installable PWA, setup page, privacy page and self-host release

**Files:**
- Create: `src/features/setup/SetupPage.tsx`, `src/features/legal/PrivacyPage.tsx`, `scripts/build-setup-sql.mjs`, `release/setup.sql`, `docs/self-host.md`, `README.md`, `LICENSE` (MIT — *my call; owner may prefer AGPL to keep hosted forks open*)
- Modify: `vite.config.ts` (vite-plugin-pwa), `src/routes.tsx`
- Test: `scripts/build-setup-sql.test.mjs` (node:test), `src/features/setup/SetupPage.test.tsx`

**Interfaces:**
- `build-setup-sql.mjs` concatenates `supabase/migrations/*.sql` in filename order into `release/setup.sql`, wrapped in one transaction, with a header comment naming the release; `pnpm release:sql` runs it.
- `/setup` (public route, shown when `VITE_SUPABASE_URL` is set but the app detects no `profiles` table, or when visited directly): generates a VAPID key pair in the browser with Web Crypto (ECDSA P-256, keys exported as base64url) and shows them with copy buttons and where to paste each (Edge Function secrets, `VITE_VAPID_PUBLIC_KEY`).
- `/privacy`: the operator rule from the spec in plain Bangla and English.
- PWA manifest: name "বরকত বাজেট", short name "বরকত", `lang: 'bn'`, `display: 'standalone'`, theme colour, icons 192/512/maskable; service worker imports `sw-push.js`.

- [ ] **Step 1: Write the failing tests:**
  - `build-setup-sql` output starts with `begin;`, ends with `commit;`, contains `0001_core` before `0005_reminders`.
  - `SetupPage` generates a public key that decodes to 65 bytes starting with `0x04`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement; write `docs/self-host.md` in Bangla with English below: create Supabase project → SQL editor → paste `release/setup.sql` → add `project_url` and `service_role_key` to Vault (one snippet) → enable Google provider → create Resend account and key → deploy the Edge Function from the dashboard editor and set its secrets → one-click deploy button (Netlify/Vercel/Cloudflare Pages) with the three `VITE_` variables → open `/setup` for VAPID keys. Include the free-project pause warning and that the operator can technically read data (privacy page).
- [ ] **Step 4:** `pnpm test`, `pnpm build`; Lighthouse PWA check on `pnpm preview` reports installable. Manual: follow `docs/self-host.md` once on a fresh Supabase project with no terminal step.
- [ ] **Step 5:** Commit `feat: installable PWA, setup page and no-terminal self-host release`.
