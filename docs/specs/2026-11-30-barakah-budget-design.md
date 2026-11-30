# Barakah Budget — design

Date: 2026-11-30. Status: draft for owner approval. Working name; the owner may rename it.

## Intent and why

A free, open-source household budgeting app that applies Islamic principles of consumption:
needs before wants, moderation, no waste. The owner will use it for their own household and
wants it to help others do the same. It is not primarily a business; the paid plans exist to
cover running costs and to help people who cannot set it up themselves.

**Primary audience:** young (Gen Z) Bangladeshi Muslim wives who have just started a household,
run it day to day, and want to save money. The husband is a full co-user. Bangla is the first
language; tone is a supportive friend, never a scold.

## Goals

- Before buying, the user thinks about whether an item is a necessity, a need or a want, using
  questions grounded in the maqasid framework (al-Ghazali, al-Shatibi).
- The user always sees how much of the month's money is left and how much has been saved.
- A couple runs one shared household budget; each spouse also has a private personal ledger.
- Savings can be split into sectors (emergency, sadaqah, halal investment, goals).
- Daily reminders keep logging a habit.
- Anyone can self-host it free by creating a Supabase project and entering its credentials.

## Non-goals (v1)

- Bank or bKash/Nagad API integration (payment method is a label only).
- Zakat calculation, WhatsApp reminders, payments/subscriptions, setup service (all later).
- Native app-store apps.
- Investment advice or labelling specific financial products halal/haram.

## Anti-goals (a failure even if it works)

- The app issues religious rulings with false authority. Every question, tier and suggestion
  shows its source or is labelled as the app's own rule / a suggestion.
- A spouse, a viewer or any other user can read someone's personal ledger. This is enforced by
  RLS. The database operator (the owner on our cloud, the family itself when self-hosted) can
  technically bypass RLS; the privacy policy commits that the operator never opens a personal
  ledger. Owner's decision 2026-11-30: no client-side encryption in v1; it may be added later
  for the cloud plan only.
- It blocks purchases or shames the user. It warns; the user decides.
- Self-hosting needs a server to run or real technical skill beyond following a guide.

## Constraints

- Auth: email and Google (Supabase Auth).
- Database: Supabase (Postgres). Privacy enforced with Row Level Security, not only in the UI.
- Free and open source on GitHub.
- Self-host = own Supabase project + migrations + env values + static deploy.
- Currency BDT; default timezone Asia/Dhaka.
- Supabase free projects pause after a period of inactivity; the self-host guide must say so.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **A. React + Vite PWA, all backend in Supabase** (chosen) | Static files host anywhere free; no server to run; easiest self-host; RLS keeps privacy in the database. iPhone web push only works once the app is added to the Home Screen (iOS 16.4+). |
| B. Next.js with server code + Supabase | Slightly easier later for payments; self-host needs Vercel/Docker and more moving parts. No SEO need since everything is behind login. |
| C. Flutter mobile app + Supabase | Best native push and store presence; store fees; self-host with own credentials would need users to rebuild the app — effectively impossible. |

The owner picked **A**. Server-side work (reminders, later WhatsApp and payments) runs in
Supabase Edge Functions scheduled with pg_cron. A public landing page, when needed, is a
separate small site.

**Stack (builder may adjust within A):** React, Vite, TypeScript, Tailwind, shadcn/ui,
vite-plugin-pwa, supabase-js, i18n with Bangla default and English.

## Design

### Households, members, ledgers

- A **household** has members with a role:
  - `partner` (husband and wife): full read/write on the household ledger.
  - `viewer`: invited family member, read-only on the household ledger. No reminders.
- A user creates a household on first sign-in or joins one through an invite link/email.
  v1: a user is a `partner` in at most one household; viewer memberships do not count toward
  that limit (a mother can run her own household and view her daughter's). The creator is the
  household owner and manages invites. No hard limit on the number of partners. *(my call)*
- **Leaving / removal** (including divorce): the member loses all access to the household
  ledger, past entries included. Entries they logged stay in the household, still attributed
  to them by name. If the owner leaves, ownership passes to the remaining partner. *(my call)*
- There is no admin role in the app.
- Every user has one **personal ledger**, visible only to that user. Same features as the
  household ledger (income, plan, expenses, savings sectors). Applies to both spouses equally.
- **Transfers** between a personal ledger and the household ledger are their own entry type,
  in both directions (a wife contributing to the household, or a household allowance to a
  personal ledger). The receiving side counts it as income; the sending side shows it as
  "transfer out". A transfer is never part of "Spent" and never goes through the Need/Want
  check. The household side shows only "From/To <name>: amount"; nothing else of the personal
  ledger is exposed. *(my call)*

### Month and income

- A budget month is a calendar month (my call; a custom start day for salary dates is a later option).
- Each ledger has a monthly income per month: either an exact total or an average figure, with
  multiple income lines allowed (husband's salary, wife's income). Copied forward to the next
  month as a starting value.

### Monthly plan and the Need/Want check

The user adds planned items: name, quantity, unit price (total computed).

For an item name not yet classified in this ledger, the app asks, in order:

1. **Halal and wholesome?** If no, the app says so gently and does not classify it.
2. **Without it, is life, health, faith, mind, family or livelihood at risk?** Yes → **জরুরি / Necessity** (daruriyyat).
3. **Life goes on, but would there be real hardship?** Yes → **প্রয়োজনীয় / Need** (hajiyyat).
4. Otherwise → **শখের / Want** (tahsiniyyat).
5. **Is the amount or price beyond what is customary for your means?** Shown for every tier as
   an excess (israf) nudge; answer is stored, never blocks.

Each question shows its source on tap (see Sources). The three classical names appear as
secondary labels.

**Extra checks for a Want** (warnings, never blocks):
- *Can you afford it twice?* — 2 × item total ≤ **Planned left** (defined under Always-visible
  status). Labelled as "your rule", not a religious ruling (no source found for it).
- *Do you have the full amount now?* — item total ≤ **Available now**.
- Projected remaining after adding it is shown before confirming.

**Override:** the user may change the verdict and must type a short reason. Verdict, answers
and reason are stored.

**Memory:** the verdict is remembered per ledger by normalized item name; adding the same item
again reuses it silently with an option to re-ask. Tiers depend on a household's custom and
means (`urf`), so verdicts are never shared across households.

**Spending order reminder:** the plan view orders items Necessity → Need → savings → Want,
reflecting Sahih Muslim 997 (self, then family, then others).

### Daily expenses

- The user logs an actual expense: amount, item, date, payment method
  (cash / bKash / Nagad / bank / card), optional link to a plan item.
- An expense not linked to a plan item goes through the same check (reusing memory).
- Partners on a household ledger both log; each entry records who logged it.

### Always-visible status

Each month the user sets a **saving goal** for the ledger (an amount; copied forward from the
previous month; the app suggests one once there is history). It sits in the plan between Needs
and Wants. *(my call)*

A header on every ledger screen shows for the current month:
- **Income** (including transfers in, minus transfers out)
- **Planned left** = income − planned items − saving goal
- **Spent** = sum of actual expenses
- **Available now** = income − spent − saving goal
- **Saved this month** = income − spent (so far), shown against the saving goal

Each add shows the effect on these before confirming. Copy is gentle, e.g. "Adding this puts you
৳3,500 behind your saving goal this month."

### Savings sectors

- The user splits the month's savings across sectors by percentage or fixed amount.
- Defaults: Emergency fund (target 3–6 months of expenses), Sadaqah, Halal investment,
  Goals (e.g. Qurbani, Hajj, gold). User can add, rename, delete.
- Optional **Sunnah template**: ⅓ sadaqah, ⅓ family, ⅓ reinvest (Sahih Muslim 2984),
  presented as an ideal, not a default.
- All percentages are labelled as suggestions, not rulings. No product is labelled halal/haram.
- Each sector keeps a **running balance across months** and shows progress to its target.
- **Month close:** when a month ends, the app asks the user to allocate what was actually saved
  across sectors, pre-filled by the chosen split. Unallocated money stays in an "Unallocated"
  sector until the user moves it. Nothing disappears. *(my call)*
- The user can record a **withdrawal** from a sector (e.g. using the emergency fund) with a note.
- The app records these numbers only; it never moves real money.

### Reminders

- Per user settings: reminder time, timezone (default Asia/Dhaka), channels (email, web push), on/off.
- pg_cron runs every few minutes; an Edge Function finds users whose local reminder time just
  passed and sends **one reminder per user per day**, covering both their ledgers:
  - If **this user** logged anything (either ledger) in the last 24 hours: "Anything else to
    add today?"
  - If not: "Nothing has been added today." A spouse's entries do not suppress it. *(my call)*
- Only `partner` members get household reminders. Content never includes amounts from a
  personal ledger.
- Email via a transactional provider (e.g. Resend); self-hosters supply their own key.
  Web push via VAPID keys generated during setup.
- WhatsApp utility template reminders: later, cloud plan only, cost passed into the subscription.

### Self-hosting

- **No terminal needed** (the anti-goal requires it): the release ships one SQL file pasted into
  the Supabase SQL editor (schema, RLS, cron schedule); a setup page in the app generates the
  VAPID keys in the browser; a one-click deploy button for the static build; the guide covers
  enabling Google auth and entering the Supabase URL, anon key and email provider key.
  Contributors may still use the Supabase CLI for development.
- The guide warns about free-project pausing.
- Code must be identical for self-host and cloud; the cloud is just our own deployment.

### Plans (business)

1. Free forever, open source on GitHub.
2. Our cloud: ৳200/month (later; needs payments).
3. Setup service: one-time ৳1,000 — we deploy it to the user's own accounts (later).

The system is designed so these do not need separate code paths.

## v1 scope

**Launch shape:** v1 runs for the owner's own household and for self-hosters. There are no
public sign-ups on a hosted instance until the cloud plan ships, which is when the privacy
policy, terms, abuse limits and email budget become necessary. *(my call, recommended to the
owner; open for change)* Self-host instances still need a short privacy page stating the
operator rule above.

Auth; households, invites, roles; personal ledgers with RLS; monthly income; plan with the
Need/Want check and memory; daily expenses with payment method; status header; savings sectors;
daily email and web push reminders; installable PWA; Bangla/English; self-host guide.

**Later:** zakat (nisab gold/silver with daily BDT prices, lunar hawl, madhhab setting, jewellery
rule), WhatsApp reminders, cloud subscription and payments, setup service, custom month start.

## Content review

Before public launch, the classification questions, labels and the Sunnah template text should
be reviewed by a qualified scholar. The owner will arrange this if possible.

## Left to the builder

Database schema, folder layout, component library details, routing, offline caching strategy,
exact copy wording (Bangla first), test approach, choice of email provider, invite mechanics.

## Sources

- al-Shatibi, *al-Muwafaqat* — the three tiers (summary: https://islam.wiki/books/al-muwafaqat-shatibi/3)
- al-Ghazali, *al-Mustasfa* — the five essentials
- Musadik et al., "Maqasid Syariah in Islamic Consumption", IJBE 2(4), 2020 — https://repo.uum.edu.my/id/eprint/31430/
- Qur'an 7:31, 25:67 — moderation, no excess
- Sahih Muslim 997 — spending order: https://sunnah.com/muslim:997a
- Sahih Muslim 2984 — the one-third model: https://sunnah.com/muslim:2984a
- UiTM study on Malaysian Muslim household planning — emergency fund 3–6 months: https://ir.uitm.edu.my/id/eprint/133028
- Not yet read in full, worth reading before launch: Chapra (2008), *The Islamic Vision of Development in the Light of Maqasid al-Shariah*.
