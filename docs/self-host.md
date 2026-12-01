# নিজের বরকত বাজেট চালু করুন (Self-hosting guide)

বাংলা আগে, ইংরেজি নিচে। কোনো টার্মিনাল বা কমান্ড লাগবে না। সব ধাপ ব্রাউজারে করা যায়, এবং প্রতিটি ধাপ শুধু আগের ধাপে পাওয়া জিনিস ব্যবহার করে। প্রায় ৪৫ মিনিট লাগে। (English is below, starting at "Run your own Barakah Budget".)

## বাংলা

### আগে জেনে নিন

- **ফ্রি Supabase প্রকল্প বন্ধ (pause) হয়ে যায়**, যদি কয়েক দিন (এখন ৭ দিন) কেউ ব্যবহার না করে। তখন অ্যাপ খুলবে না। Supabase ড্যাশবোর্ডে গিয়ে "Restore" চাপলে আবার চালু হয়। ঘরের সবাই নিয়মিত ব্যবহার করলে সমস্যা হয় না।
- **গোপনীয়তা:** প্রত্যেকের ব্যক্তিগত হিসাব ডাটাবেসের নিয়মে (RLS) আটকানো, স্বামী-স্ত্রীও একে অপরেরটা দেখতে পায় না। কিন্তু **যিনি Supabase প্রকল্পটি চালান (নিজে সেলফ-হোস্ট করলে আপনি), তিনি প্রযুক্তিগতভাবে সবকিছু পড়তে পারেন।** তাঁর দায়িত্ব: কারও ব্যক্তিগত হিসাব কখনো না খোলা। অ্যাপের `/privacy` পাতায় এটি সোজা ভাষায় লেখা আছে।
- **ধর্মীয় যাচাই:** অ্যাপের শ্রেণিবিন্যাসের প্রশ্ন, লেবেল ও সুন্নাহ-টেমপ্লেটের লেখা জনসাধারণের জন্য চালুর আগে একজন যোগ্য আলেমকে দিয়ে দেখিয়ে নেওয়া উচিত। এগুলো সুপারিশ, ফতোয়া নয়।

### ধাপ ১: Supabase প্রকল্প বানান

1. [supabase.com](https://supabase.com) এ ফ্রি অ্যাকাউন্ট খুলে **New project** চাপুন। নাম দিন, একটি শক্ত ডাটাবেস পাসওয়ার্ড দিন (লিখে রাখুন), অঞ্চল বেছে নিন (বাংলাদেশের কাছে Singapore)।
2. প্রকল্প তৈরি হলে **Project Settings → API** থেকে টুকে রাখুন: **Project URL** এবং **anon public key**।

### ধাপ ২: ডাটাবেস সাজান (একটি SQL ফাইল)

1. বাম মেনুতে **SQL Editor → New query** খুলুন।
2. `release/setup.sql` ফাইলের পুরো লেখা কপি করে বসান, তারপর **Run** চাপুন। **একবারই চালাবেন।** কোনো ভুল হলে কিছুই বসে না (সব একসাথে হয়), তখন সমস্যা ঠিক করে আবার চালাতে পারবেন।
3. "Success" দেখালে হয়ে গেছে। এতে টেবিল, গোপনীয়তার নিয়ম ও প্রতি ৫ মিনিটের স্মরণ-কাজ (cron) বসে।

### ধাপ ৩: Vault-এ দুটি গোপন মান রাখুন

স্মরণ-কাজটি Edge Function ডাকতে এই দুটি মান পড়ে। **SQL Editor**-এ নতুন query খুলে নিচের দুই লাইন (আপনার মান দিয়ে) Run করুন:

```sql
select vault.create_secret('https://আপনার-প্রকল্প-আইডি.supabase.co', 'project_url');
select vault.create_secret('আপনার-service_role-চাবি', 'service_role_key');
```

**গুরুত্বপূর্ণ:** `service_role_key` হতে হবে **পুরোনো ধাঁচের JWT `service_role` চাবি**। **Project Settings → API**-তে যে লম্বা চাবিটি `eyJ…` দিয়ে শুরু হয়, সেটি। নতুন `sb_secret_…` চাবি **চলবে না**, কারণ ফাংশনটি পাওয়া চাবিকে নিজের `SUPABASE_SERVICE_ROLE_KEY`-এর সাথে হুবহু মেলায়। এই চাবি কোথাও খোলা জায়গায় বা অ্যাপে বসাবেন না।

### ধাপ ৪: অ্যাপ ডিপ্লয় করুন (এক ক্লিক)

প্রথমে এই কোড আপনার নিজের GitHub অ্যাকাউন্টে fork করুন। **নিচের ঠিকানাগুলোতে `OWNER` কেটে আপনার GitHub ইউজারনেম বসান।** বাটনে ক্লিক করলে তিনটি `VITE_` মান চাইবে:

| মান | কোথা থেকে |
|---|---|
| `VITE_SUPABASE_URL` | ধাপ ১-এর Project URL |
| `VITE_SUPABASE_ANON_KEY` | ধাপ ১-এর anon public key |
| `VITE_VAPID_PUBLIC_KEY` | এখন ফাঁকা রাখুন। ধাপ ৬-এ তৈরি হবে |

- Netlify: `https://app.netlify.com/start/deploy?repository=https://github.com/OWNER/barakah-budget` (প্রকল্পের `netlify.toml` থেকে মানগুলোর প্রশ্ন আসে)
- Vercel: `https://vercel.com/new/clone?repository-url=https://github.com/OWNER/barakah-budget&env=VITE_SUPABASE_URL,VITE_SUPABASE_ANON_KEY,VITE_VAPID_PUBLIC_KEY`
- Cloudflare Pages: Workers & Pages → Create → Pages → GitHub রিপোজিটরি বেছে নিন। Build command `pnpm build`, output directory `dist`, Environment variables-এ ওই তিনটি।

অ্যাপের ভেতরের ঠিকানা (যেমন `/invite/…`, `/setup`) তিন জায়গাতেই কাজ করে, কারণ রিপোজিটরিতে প্রয়োজনীয় ফাইল আছে: `netlify.toml` (Netlify), `vercel.json` (Vercel), `public/_redirects` (Cloudflare Pages)। ডিপ্লয় শেষে আপনার অ্যাপের ঠিকানা পাবেন।

### ধাপ ৫: সাইন-ইন সাজান (এখন অ্যাপের ঠিকানা জানা আছে)

1. **Authentication → URL Configuration:** **Site URL**-এ আপনার অ্যাপের ঠিকানা দিন এবং **Redirect URLs**-এ যোগ করুন `আপনার-ঠিকানা/**`। এটি না দিলে আমন্ত্রণ-লিংক ও সাইন-ইন লিংক কাজ করবে না।
2. **Authentication → Providers → Google:** চালু করুন। Google Cloud Console-এ একটি OAuth client (Web) বানিয়ে Client ID ও Secret এখানে দিন, আর Google-এর "Authorized redirect URI"-তে Supabase-এর দেখানো callback (`https://আপনার-প্রকল্প-আইডি.supabase.co/auth/v1/callback`) বসান। ইমেইল সাইন-ইন আগে থেকেই চালু।
3. **সতর্কতা:** Supabase-এর নিজস্ব ইমেইল পাঠানোর সীমা খুব কম (ঘণ্টায় কয়েকটি)। পরিবারের বাইরে ব্যবহার করলে ধাপ ৮-এর পর **Authentication → SMTP Settings**-এ Resend-এর SMTP বসান (host `smtp.resend.com`, port `465`, user `resend`, password আপনার Resend API key)।

#### ঐচ্ছিক: ইমেইলের বদলে ফোন নম্বর দিয়ে সাইন-ইন

ডিফল্টভাবে সাইন-ইন ফ্রি (ইমেইল লিংক + Google) — এর জন্য আলাদা কিছু করার দরকার নেই। চাইলে হোস্টের (Netlify/Vercel/Cloudflare) Environment variables-এ `VITE_AUTH_MODE=phone` বসিয়ে অ্যাপ **আবার ডিপ্লয়** করলে ইমেইলের বদলে ফোন নম্বর + SMS কোড দিয়ে সাইন-ইন করা যায় (Google তখনও থাকবে)। এর জন্য আপনার Supabase প্রকল্পের **Authentication → Providers → Phone**-এ একটা SMS/Verify provider (যেমন Twilio Verify, Supabase-এর ডকুমেন্টেশনে যেটা উদাহরণ হিসেবে আছে) বসাতে হবে — **এটা ঐচ্ছিক এবং প্রতিটা SMS-এর জন্য টাকা লাগে**। ফ্ল্যাগটা ফাঁকা রাখলে এখনকার মতোই ফ্রি থাকবে।

### ধাপ ৬: বিজ্ঞপ্তির চাবি বানান (ব্রাউজারেই)

1. আপনার অ্যাপের ঠিকানায় `/setup` যোগ করে খুলুন (যেমন `https://আপনার-অ্যাপ.netlify.app/setup`)।
2. **চাবি তৈরি করুন** চাপুন। পাবলিক ও প্রাইভেট চাবি দেখাবে, প্রতিটির পাশে **কপি** বাটন আছে। পাতাটি খোলা রাখুন বা চাবি দুটি লিখে রাখুন।

### ধাপ ৭: পাবলিক চাবি অ্যাপে বসান

হোস্টের (Netlify/Vercel/Cloudflare) Environment variables-এ `VITE_VAPID_PUBLIC_KEY`-তে পাবলিক চাবিটি বসান, তারপর অ্যাপ **আবার ডিপ্লয়** করুন। আইফোনে বিজ্ঞপ্তি পেতে অ্যাপটি আগে **Home Screen-এ যোগ করে** সেখান থেকে খুলতে হয় (iOS ১৬.৪ বা নতুন)।

### ধাপ ৮: স্মরণ-ইমেইলের জন্য Resend

1. [resend.com](https://resend.com)-এ ফ্রি অ্যাকাউন্ট খুলুন, **API Keys** থেকে একটি key বানান।
2. নিজের ডোমেইন যাচাই করুন (**Domains**), তারপর প্রেরক ঠিক করুন, যেমন `Barakah Budget <reminder@আপনার-ডোমেইন>`। ডোমেইন ছাড়া Resend শুধু আপনার নিজের ইমেইলে পাঠাতে দেয়।
3. ইমেইল না চাইলে এই ধাপ বাদ দিন; তখন শুধু ফোন-বিজ্ঞপ্তি চলবে।

### ধাপ ৯: স্মরণ-কাজ (Edge Function) বসান

1. Supabase-এ **Edge Functions → Deploy a new function → Via Editor** চাপুন।
2. নাম দিন ঠিক `send-reminders` (বদলাবেন না)।
3. এডিটরের লেখা মুছে `release/send-reminders.ts` ফাইলের পুরোটা বসান (ফাইলটি একটাই, তাই ড্যাশবোর্ডে চলে)।
4. **"Verify JWT" বন্ধ (off) করুন।** ফাংশনের সেটিংসে এই সুইচটি থাকে। ফাংশনটি নিজেই চাবি মিলিয়ে দেখে, আর ধাপ ৩-এর চাবি চালু থাকলে প্ল্যাটফর্মের যাচাইয়ে আটকে যেতে পারে। তারপর **Deploy**।
5. **Edge Functions → Secrets** এ যোগ করুন (`SUPABASE_URL` ও `SUPABASE_SERVICE_ROLE_KEY` নিজে থেকেই থাকে; সেটি ধাপ ৩-এর চাবির সাথে একই হতে হবে):

| Secret | মান |
|---|---|
| `RESEND_API_KEY` | ধাপ ৮-এর API key |
| `REMINDER_FROM` | ধাপ ৮-এর প্রেরক |
| `VAPID_PUBLIC_KEY` | ধাপ ৬-এর পাবলিক চাবি |
| `VAPID_PRIVATE_KEY` | ধাপ ৬-এর প্রাইভেট চাবি (শুধু এখানে) |
| `VAPID_SUBJECT` | `mailto:আপনার-ইমেইল` |

### শেষ: নিজে একবার দেখে নিন

অ্যাপ খুলে ইমেইলে সাইন-ইন করুন, পরিবার বানান, স্বামী/স্ত্রীকে আমন্ত্রণ পাঠান, **সেটিংস → স্মরণ করিয়ে দেওয়া** থেকে বিজ্ঞপ্তি চালু করুন। অ্যাপ খুললে সেটআপ বার্তা দেখালে বুঝবেন ধাপ ১, ২ বা `VITE_` মানগুলো বাকি আছে।

---

## English

# Run your own Barakah Budget

No terminal or commands needed: every step is done in a browser, and each step only uses what the earlier steps produced. It takes about 45 minutes.

### Before you start

- **A free Supabase project pauses** after a period of no use (currently 7 days). The app will not open until you press "Restore" in the Supabase dashboard. If your household uses it regularly, this does not happen.
- **Privacy:** each personal ledger is locked by database rules (RLS), so even your spouse cannot read it. But **whoever runs the Supabase project (you, when you self-host) can technically read everything.** Their duty is never to open anyone's personal ledger. The app's `/privacy` page says this plainly.
- **Religious review:** the classification questions, labels and Sunnah template text should be reviewed by a qualified scholar before any public launch. They are suggestions, not rulings.

### Step 1: Create the Supabase project

1. Sign up free at [supabase.com](https://supabase.com), press **New project**, name it, set a strong database password (write it down) and pick a region.
2. In **Project Settings → API**, note the **Project URL** and the **anon public key**.

### Step 2: Set up the database (one SQL file)

1. Open **SQL Editor → New query**.
2. Paste the whole of `release/setup.sql` and press **Run**. **Run it once.** It is one transaction: if anything fails nothing is applied, and you can fix the problem and run it again.
3. "Success" means done. It creates the tables, the privacy rules and the five-minute reminder job (cron).

### Step 3: Put two secrets in Vault

The reminder job reads these two values to call the Edge Function. In a new SQL Editor query run (with your own values):

```sql
select vault.create_secret('https://YOUR-PROJECT-REF.supabase.co', 'project_url');
select vault.create_secret('YOUR-SERVICE-ROLE-KEY', 'service_role_key');
```

**Important:** `service_role_key` must be the **legacy JWT `service_role` key**: the long key starting with `eyJ…` in **Project Settings → API**. A new `sb_secret_…` key will **not** work, because the function compares the bearer it receives exactly with its own `SUPABASE_SERVICE_ROLE_KEY`. Never put this key in the app or anywhere public.

### Step 4: Deploy the app (one click)

Fork this repository to your own GitHub account first. **In the addresses below, replace `OWNER` with your GitHub username.** Each button asks for three `VITE_` values:

| Value | Where it comes from |
|---|---|
| `VITE_SUPABASE_URL` | the Project URL from step 1 |
| `VITE_SUPABASE_ANON_KEY` | the anon public key from step 1 |
| `VITE_VAPID_PUBLIC_KEY` | leave empty now; you make it in step 6 |

- Netlify: `https://app.netlify.com/start/deploy?repository=https://github.com/OWNER/barakah-budget` (the project's `netlify.toml` is what makes it ask for the values)
- Vercel: `https://vercel.com/new/clone?repository-url=https://github.com/OWNER/barakah-budget&env=VITE_SUPABASE_URL,VITE_SUPABASE_ANON_KEY,VITE_VAPID_PUBLIC_KEY`
- Cloudflare Pages: Workers & Pages → Create → Pages → pick the GitHub repository, build command `pnpm build`, output directory `dist`, and add the three variables.

The app's own addresses (`/invite/…`, `/setup`) work on all three, because the repository carries what each needs: `netlify.toml` (Netlify), `vercel.json` (Vercel) and `public/_redirects` (Cloudflare Pages). When the deploy finishes you get your app address.

### Step 5: Set up sign-in (you now know the app address)

1. **Authentication → URL Configuration:** set **Site URL** to your app address and add `<your app address>/**` to **Redirect URLs**. Without this, invite links and sign-in links do not work.
2. **Authentication → Providers → Google:** enable it. Create a Web OAuth client in Google Cloud Console, paste its Client ID and Secret here, and add Supabase's callback (`https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`) as the authorized redirect URI. Email sign-in is on by default.
3. **Warning:** Supabase's built-in email sender allows only a few messages an hour. For use beyond your own family, after step 8 set Resend as SMTP in **Authentication → SMTP Settings** (host `smtp.resend.com`, port `465`, user `resend`, password your Resend API key).

#### Optional: sign in with phone number instead of email

Sign-in is free by default (email link + Google) — no setup needed for that. If you'd rather use phone number + SMS code instead of email, on your host (Netlify/Vercel/Cloudflare) set the environment variable `VITE_AUTH_MODE` to `phone` and **deploy the app again** (Google sign-in still works). This needs an SMS/Verify provider (e.g. Twilio Verify, the example Supabase's own docs use) configured in your project's **Authentication → Providers → Phone** — **this is optional and costs money per SMS**. Leave the flag blank and it stays free, exactly as today.

### Step 6: Make the notification keys (in the browser)

1. Open your app address with `/setup` added, for example `https://your-app.netlify.app/setup`.
2. Press **Generate keys**. A public and a private key appear, each with a **Copy** button. Keep the page open or write both down.

### Step 7: Put the public key into the app

On your host (Netlify/Vercel/Cloudflare), set the environment variable `VITE_VAPID_PUBLIC_KEY` to the public key, then **deploy the app again**. On an iPhone, notifications need the app added to the Home Screen first and opened from there (iOS 16.4 or newer).

### Step 8: Resend, for reminder emails

1. Sign up free at [resend.com](https://resend.com) and create an API key under **API Keys**.
2. Verify your domain under **Domains**, then choose the sender, such as `Barakah Budget <reminder@your-domain>`. Without a verified domain, Resend only delivers to your own email.
3. Skip this step if you do not want emails; push notifications still work.

### Step 9: Deploy the reminder function

1. In Supabase, **Edge Functions → Deploy a new function → Via Editor**.
2. Name it exactly `send-reminders`.
3. Replace the editor's contents with the whole of `release/send-reminders.ts` (a single file, built for the dashboard editor).
4. **Turn "Verify JWT" off** in the function's settings. The function checks the bearer itself, and the platform's own check can reject it. Then **Deploy**.
5. Under **Edge Functions → Secrets** add (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically; the latter must be the same key you stored in Vault in step 3):

| Secret | Value |
|---|---|
| `RESEND_API_KEY` | the API key from step 8 |
| `REMINDER_FROM` | the sender from step 8 |
| `VAPID_PUBLIC_KEY` | the public key from step 6 |
| `VAPID_PRIVATE_KEY` | the private key from step 6 (only here) |
| `VAPID_SUBJECT` | `mailto:your-email` |

### Last: try it once

Open the app, sign in by email, create a household, invite your spouse, and turn on reminders under **Settings → Reminders**. If the app shows a setup notice instead, step 1, step 2 or the `VITE_` values are still missing.

### For developers

`pnpm release` rebuilds `release/setup.sql` and `release/send-reminders.ts` from `supabase/migrations` and `supabase/functions/send-reminders`. A test fails when the committed files are out of date, so run it after changing either source.
