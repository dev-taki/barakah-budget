# নিজের বরকত বাজেট চালু করুন (Self-hosting guide)

বাংলা আগে, ইংরেজি নিচে। কোনো টার্মিনাল বা কমান্ড লাগবে না। সব ধাপ ব্রাউজারে করা যায়।
প্রায় ৪৫ মিনিট লাগে। (English is below, starting at "Run your own Barakah Budget".)

## বাংলা

### আগে জেনে নিন

- **ফ্রি Supabase প্রকল্প ক্ষণিকের জন্য বন্ধ (pause) হয়ে যায়**, যদি কয়েক দিন (এখন ৭ দিন) কেউ ব্যবহার না করে। তখন অ্যাপ খুলবে না। Supabase ড্যাশবোর্ডে গিয়ে "Restore" চাপলে আবার চালু হয়। ঘরের সবাই নিয়মিত ব্যবহার করলে সমস্যা হয় না।
- **গোপনীয়তা:** প্রত্যেকের ব্যক্তিগত হিসাব ডাটাবেসের নিয়মে (RLS) আটকানো, স্বামী-স্ত্রীও একে অপরেরটা দেখতে পায় না। কিন্তু **যিনি Supabase প্রকল্পটি চালান (নিজে সেলফ-হোস্ট করলে আপনি), তিনি প্রযুক্তিগতভাবে সবকিছু পড়তে পারেন।** তাঁর দায়িত্ব: কারও ব্যক্তিগত হিসাব কখনো না খোলা। অ্যাপের `/privacy` পাতায় এটি সোজা ভাষায় লেখা আছে।
- **ধর্মীয় যাচাই:** অ্যাপের শ্রেণিবিন্যাসের প্রশ্ন, লেবেল ও সুন্নাহ-টেমপ্লেটের লেখা জনসাধারণের জন্য চালুর আগে একজন যোগ্য আলেমকে দিয়ে দেখিয়ে নেওয়া উচিত। এগুলো সুপারিশ, ফতোয়া নয়।

### ধাপ ১: Supabase প্রকল্প বানান

1. [supabase.com](https://supabase.com) এ ফ্রি অ্যাকাউন্ট খুলে **New project** চাপুন। নাম দিন, একটি শক্ত ডাটাবেস পাসওয়ার্ড দিন (লিখে রাখুন), অঞ্চল বেছে নিন (বাংলাদেশের কাছে Singapore)।
2. প্রকল্প তৈরি হলে **Project Settings → API** থেকে দুটি মান টুকে রাখুন: **Project URL** এবং **anon public key**। (`service_role` চাবি আলাদা, সেটি কাউকে দেবেন না।)

### ধাপ ২: ডাটাবেস সাজান (একটি SQL ফাইল)

1. বাম মেনুতে **SQL Editor → New query** খুলুন।
2. এই প্রকল্পের `release/setup.sql` ফাইলটির পুরো লেখা কপি করে বসান, তারপর **Run** চাপুন। **একবারই চালাবেন।** কোনো ভুল হলে কিছুই বসে না (সব একসাথে হয়), তখন সমস্যা ঠিক করে আবার চালাতে পারবেন।
3. নিচে "Success" দেখালে হয়ে গেছে। এতে টেবিল, গোপনীয়তার নিয়ম ও প্রতি ৫ মিনিটের স্মরণ-কাজ (cron) বসে।

### ধাপ ৩: Vault-এ দুটি গোপন মান রাখুন

স্মরণ-কাজটি Edge Function ডাকতে এই দুটি মান পড়ে। **SQL Editor**-এ নতুন query খুলে নিচের দুই লাইন লিখুন (আপনার মান দিয়ে), তারপর Run করুন:

```sql
select vault.create_secret('https://আপনার-প্রকল্প-আইডি.supabase.co', 'project_url');
select vault.create_secret('আপনার-service_role-চাবি', 'service_role_key');
```

`service_role` চাবি **Project Settings → API** এ পাবেন। এটি কোনো খোলা জায়গায় বা অ্যাপের সেটিংসে বসাবেন না।

### ধাপ ৪: সাইন-ইন সাজান

1. **Authentication → URL Configuration:** **Site URL**-এ আপনার অ্যাপের ঠিকানা দিন (ধাপ ৬-এর পর পাবেন, তখন ফিরে এসে বসান)। **Redirect URLs**-এ যোগ করুন `আপনার-ঠিকানা/**`। এটি না দিলে আমন্ত্রণ-লিংক ও সাইন-ইন লিংক কাজ করবে না।
2. **Authentication → Providers → Google:** চালু করুন। Google Cloud Console-এ একটি OAuth client (Web) বানিয়ে Client ID ও Secret এখানে দিন, আর Google-এর "Authorized redirect URI"-তে Supabase-এর দেখানো callback ঠিকানা (`https://আপনার-প্রকল্প-আইডি.supabase.co/auth/v1/callback`) বসান। ইমেইল সাইন-ইন আগে থেকেই চালু।
3. **সতর্কতা:** Supabase-এর নিজস্ব ইমেইল পাঠানোর সীমা খুব কম (ঘণ্টায় কয়েকটি)। পরিবারের বাইরে ব্যবহার করলে **Authentication → SMTP Settings**-এ Resend-এর SMTP বসান (host `smtp.resend.com`, port `465`, user `resend`, password আপনার Resend API key)।

### ধাপ ৫: স্মরণ-ইমেইলের জন্য Resend

1. [resend.com](https://resend.com)-এ ফ্রি অ্যাকাউন্ট খুলুন, **API Keys** থেকে একটি key বানান।
2. নিজের ডোমেইন যাচাই করুন (**Domains**), তারপর যে ঠিকানা থেকে ইমেইল যাবে সেটি ঠিক করুন, যেমন `Barakah Budget <reminder@আপনার-ডোমেইন>`। ডোমেইন ছাড়া Resend শুধু আপনার নিজের ইমেইলে পাঠাতে দেয়।
3. ইমেইল না চাইলে এই ধাপ বাদ দিন; তখন শুধু ফোন-বিজ্ঞপ্তি চলবে।

### ধাপ ৬: অ্যাপ ডিপ্লয় করুন (এক ক্লিক)

নিচের যেকোনো একটি বাটনে ক্লিক করে প্রকল্পটি নিজের GitHub-এ কপি করুন। (প্রথমে এই কোড আপনার নিজের GitHub অ্যাকাউন্টে fork করুন, তারপর বাটনের ঠিকানায় `OWNER/barakah-budget` আপনার নামে বদলে নিন।) তিনটি `VITE_` মান চাইবে:

| মান | কোথা থেকে |
|---|---|
| `VITE_SUPABASE_URL` | ধাপ ১-এর Project URL |
| `VITE_SUPABASE_ANON_KEY` | ধাপ ১-এর anon public key |
| `VITE_VAPID_PUBLIC_KEY` | ধাপ ৮-এ তৈরি হবে। এখন ফাঁকা রেখে ডিপ্লয় করুন |

- Netlify: `https://app.netlify.com/start/deploy?repository=https://github.com/OWNER/barakah-budget`
- Vercel: `https://vercel.com/new/clone?repository-url=https://github.com/OWNER/barakah-budget&env=VITE_SUPABASE_URL,VITE_SUPABASE_ANON_KEY,VITE_VAPID_PUBLIC_KEY`
- Cloudflare Pages: Workers & Pages → Create → Pages → GitHub repository বেছে নিন। Build command `pnpm build`, output directory `dist`, আর Environment variables-এ ওই তিনটি।

(Build command `pnpm build`, output `dist`। Netlify ও Vercel-এর জন্য রিপোজিটরিতে ঠিকানা-পুনর্নির্দেশের ফাইল আছে।) ডিপ্লয় শেষে আপনার অ্যাপের ঠিকানা পাবেন। ধাপ ৪-এ ফিরে গিয়ে সেটি Site URL ও Redirect URLs-এ বসান।

### ধাপ ৭: স্মরণ-কাজ (Edge Function) বসান

1. Supabase-এ **Edge Functions → Deploy a new function → Via Editor** চাপুন।
2. নাম দিন ঠিক `send-reminders` (এটি বদলাবেন না)।
3. এডিটরের লেখা মুছে `release/send-reminders.ts` ফাইলের পুরোটা বসান (ফাইলটি একটাই, তাই ড্যাশবোর্ডে চলে), তারপর **Deploy**।
4. **Edge Functions → Secrets** এ এই মানগুলো যোগ করুন (SUPABASE_URL ও SUPABASE_SERVICE_ROLE_KEY নিজে থেকেই থাকে):

| Secret | মান |
|---|---|
| `RESEND_API_KEY` | ধাপ ৫-এর API key |
| `REMINDER_FROM` | ধাপ ৫-এর প্রেরক, যেমন `Barakah Budget <reminder@আপনার-ডোমেইন>` |
| `VAPID_PUBLIC_KEY` | ধাপ ৮-এর পাবলিক চাবি |
| `VAPID_PRIVATE_KEY` | ধাপ ৮-এর প্রাইভেট চাবি |
| `VAPID_SUBJECT` | `mailto:আপনার-ইমেইল` |

### ধাপ ৮: বিজ্ঞপ্তির চাবি বানান (ব্রাউজারেই)

1. আপনার অ্যাপের ঠিকানায় `/setup` যোগ করে খুলুন (যেমন `https://আপনার-অ্যাপ.netlify.app/setup`)।
2. **চাবি তৈরি করুন** চাপুন। পাবলিক ও প্রাইভেট চাবি দেখাবে, প্রতিটির পাশে **কপি** বাটন আছে।
3. পাবলিক চাবি বসান হোস্টের `VITE_VAPID_PUBLIC_KEY`-তে এবং Supabase-এর `VAPID_PUBLIC_KEY` secret-এ। প্রাইভেট চাবি শুধু Supabase-এর `VAPID_PRIVATE_KEY` secret-এ। তারপর অ্যাপ আবার ডিপ্লয় করুন।
4. আইফোনে বিজ্ঞপ্তি পেতে অ্যাপটি আগে **Home Screen-এ যোগ করে** সেখান থেকে খুলতে হয় (iOS ১৬.৪ বা নতুন)।

### শেষ: নিজে একবার দেখে নিন

অ্যাপ খুলে ইমেইলে সাইন-ইন করুন, পরিবার বানান, স্বামী/স্ত্রীকে আমন্ত্রণ পাঠান, **সেটিংস → স্মরণ করিয়ে দেওয়া** থেকে বিজ্ঞপ্তি চালু করুন। অ্যাপ খুললে `/setup` বার্তা দেখালে বুঝবেন ধাপ ১, ২ বা `VITE_` মানগুলো বাকি আছে।

---

## English

# Run your own Barakah Budget

No terminal or commands needed: every step is done in a browser. It takes about 45 minutes.

### Before you start

- **A free Supabase project pauses** after a period of no use (currently 7 days). The app will not open until you press "Restore" in the Supabase dashboard. If your household uses it regularly, this does not happen.
- **Privacy:** each personal ledger is locked by database rules (RLS), so even your spouse cannot read it. But **whoever runs the Supabase project (you, when you self-host) can technically read everything.** Their duty is never to open anyone's personal ledger. The app's `/privacy` page says this plainly.
- **Religious review:** the classification questions, labels and Sunnah template text should be reviewed by a qualified scholar before any public launch. They are suggestions, not rulings.

### Step 1: Create the Supabase project

1. Sign up free at [supabase.com](https://supabase.com), press **New project**, name it, set a strong database password (write it down) and pick a region.
2. In **Project Settings → API**, note the **Project URL** and the **anon public key**. The `service_role` key is different and secret.

### Step 2: Set up the database (one SQL file)

1. Open **SQL Editor → New query**.
2. Paste the whole of `release/setup.sql` from this project and press **Run**. **Run it once.** It is one transaction: if anything fails nothing is applied, and you can fix the problem and run it again.
3. "Success" means done. It creates the tables, the privacy rules and the five-minute reminder job (cron).

### Step 3: Put two secrets in Vault

The reminder job reads these two values to call the Edge Function. In a new SQL Editor query run (with your own values):

```sql
select vault.create_secret('https://YOUR-PROJECT-REF.supabase.co', 'project_url');
select vault.create_secret('YOUR-SERVICE-ROLE-KEY', 'service_role_key');
```

Find the `service_role` key in **Project Settings → API**. Never put it in the app or anywhere public.

### Step 4: Set up sign-in

1. **Authentication → URL Configuration:** set **Site URL** to your deployed app address (you get it in step 6; come back and set it then) and add `<your app address>/**` to **Redirect URLs**. Without this, invite links and sign-in links do not work.
2. **Authentication → Providers → Google:** enable it. Create a Web OAuth client in Google Cloud Console, paste its Client ID and Secret here, and add Supabase's callback (`https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`) as the authorized redirect URI. Email sign-in is on by default.
3. **Warning:** Supabase's built-in email sender allows only a few messages an hour. For use beyond your own family, set Resend as SMTP in **Authentication → SMTP Settings** (host `smtp.resend.com`, port `465`, user `resend`, password your Resend API key).

### Step 5: Resend, for reminder emails

1. Sign up free at [resend.com](https://resend.com) and create an API key under **API Keys**.
2. Verify your domain under **Domains**, then choose the sender, such as `Barakah Budget <reminder@your-domain>`. Without a verified domain, Resend only delivers to your own email.
3. Skip this step if you do not want emails; push notifications still work.

### Step 6: Deploy the app (one click)

Fork this repository to your own GitHub account, replace `OWNER/barakah-budget` in a button address below with yours, and click. Each asks for three `VITE_` values:

| Value | Where it comes from |
|---|---|
| `VITE_SUPABASE_URL` | the Project URL from step 1 |
| `VITE_SUPABASE_ANON_KEY` | the anon public key from step 1 |
| `VITE_VAPID_PUBLIC_KEY` | made in step 8; leave empty for now |

- Netlify: `https://app.netlify.com/start/deploy?repository=https://github.com/OWNER/barakah-budget`
- Vercel: `https://vercel.com/new/clone?repository-url=https://github.com/OWNER/barakah-budget&env=VITE_SUPABASE_URL,VITE_SUPABASE_ANON_KEY,VITE_VAPID_PUBLIC_KEY`
- Cloudflare Pages: Workers & Pages → Create → Pages → pick the GitHub repository, build command `pnpm build`, output directory `dist`, and add the three variables.

The repository carries the redirect files Netlify and Vercel need for the app's routes. When the deploy finishes you get your app address; go back to step 4 and set it as the Site URL and Redirect URL.

### Step 7: Deploy the reminder function

1. In Supabase, **Edge Functions → Deploy a new function → Via Editor**.
2. Name it exactly `send-reminders`.
3. Replace the editor's contents with the whole of `release/send-reminders.ts` (it is a single file, built for the dashboard editor), then **Deploy**.
4. Under **Edge Functions → Secrets** add (`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided automatically):

| Secret | Value |
|---|---|
| `RESEND_API_KEY` | the API key from step 5 |
| `REMINDER_FROM` | the sender from step 5 |
| `VAPID_PUBLIC_KEY` | the public key from step 8 |
| `VAPID_PRIVATE_KEY` | the private key from step 8 |
| `VAPID_SUBJECT` | `mailto:your-email` |

### Step 8: Make the notification keys (in the browser)

1. Open your app address with `/setup` added, for example `https://your-app.netlify.app/setup`.
2. Press **Generate keys**. A public and a private key appear, each with a **Copy** button.
3. Paste the public key into `VITE_VAPID_PUBLIC_KEY` on your host and into the `VAPID_PUBLIC_KEY` Supabase secret. Paste the private key only into the `VAPID_PRIVATE_KEY` Supabase secret. Then deploy the app again.
4. On an iPhone, notifications need the app to be added to the Home Screen first and opened from there (iOS 16.4 or newer).

### Last: try it once

Open the app, sign in by email, create a household, invite your spouse, and turn on reminders under **Settings → Reminders**. If the app shows a setup notice instead, step 1, step 2 or the `VITE_` values are still missing.

### For developers

`pnpm release` rebuilds `release/setup.sql` and `release/send-reminders.ts` from `supabase/migrations` and `supabase/functions/send-reminders`. A test fails when the committed files are out of date, so run it after changing either source.
