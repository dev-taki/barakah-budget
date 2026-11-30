# Barakah Budget (বরকত বাজেট)

A Bangla-first household budgeting app for Muslim families. Each household shares a ledger;
every person also has a personal ledger that nobody else can read. Spending is checked gently
against Necessity, Need and Want, with the source of each question shown. It is a free,
open-source, installable web app (PWA) on Supabase, and anyone can run their own copy without
a terminal.

## Run your own

Follow [docs/self-host.md](docs/self-host.md) (Bangla first, English below). In short: create a
free Supabase project, paste `release/setup.sql` into its SQL editor, deploy this app as static
files, and open `/setup` to make the notification keys.

## Develop

Needs Node 22 (`.nvmrc`, the version Netlify builds with; a build alone runs on Node 20.19 or newer,
Vite's minimum, which `engines` states) and the pnpm version `packageManager` pins (`corepack enable`).

```sh
pnpm install
pnpm exec supabase start      # local Supabase (needs Docker); applies supabase/migrations
cp .env.example .env.local    # fill in the local URL and anon key
pnpm dev
pnpm test && pnpm lint && pnpm typecheck && pnpm build
```

After changing a migration or the `send-reminders` function, run `pnpm release` to rebuild
`release/setup.sql` and `release/send-reminders.ts`; a test fails when they are out of date.

## License

MIT, see [LICENSE](LICENSE). The owner may later choose AGPL-3.0 instead, which would keep
hosted forks open.

## Privacy

See `/privacy` in the app. In short: the database rules keep each personal ledger private, but
whoever runs the database can technically read it and promises never to open a personal ledger.
