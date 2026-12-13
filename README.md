# Finance Tracker

A personal finance tracker (React + Vite + TypeScript + Tailwind, backed by Supabase). It does two jobs:

1. **Runway**: track your money from now until your first paycheck and see whether you will end up above your leftover target (default $5,000).
2. **Month to month**: a continuous tracker where you compare actual spending with your plan (budgets, reserves/funds, extra paychecks) and adjust.

Single-user pilot for now, but every table has a `user_id` and row level security, so it can become multi-user later.

---

## Setup (first time, step by step)

### 1. Create a Supabase project
Go to [supabase.com](https://supabase.com) -> **New project**. Pick a name, a database password (save it somewhere), and a region. Wait for it to finish provisioning. (You have probably done this already.)

### 2. Run the database migrations
1. In the Supabase dashboard open **SQL Editor** (left sidebar).
2. Click **New query**.
3. Open [`supabase/all.sql`](supabase/all.sql) from this repo, copy the entire file, and paste it into the editor.
4. Click **Run**. You should see "Success. No rows returned."

`supabase/all.sql` is the files in `supabase/migrations/` joined together. If you already ran an older `all.sql` and see "permission denied for table ...", run just `supabase/migrations/0004_grants.sql` (it is safe to re-run). After changing a migration, regenerate it with `npm run db:bundle`.
(If you use the Supabase CLI you can run `supabase db push` instead; pasting is the simplest route.)

### 3. Create your user
**Authentication -> Users -> Add user -> Create new user.** Enter your email and a password, and make sure **Auto Confirm User** is checked. Click **Create user**.

### 4. Disable public signups
**Authentication -> Sign In / Providers** -> turn **off** "Allow new users to sign up" and save. The app only has a login screen, so nobody else can create an account.

*To enable signups later:* turn that setting back on. You would also need to add a signup screen to the app (none exists yet).

### 5. Find your API keys
**Project Settings -> API** (or **API Keys**). Copy:
- **Project URL**
- The **anon / publishable** key

> **Never** use or commit the `service_role` key. It bypasses all security. This app only needs the anon/publishable key; row level security is what protects your data.

### 6. Run locally
```bash
cp .env.example .env.local     # on Windows PowerShell: Copy-Item .env.example .env.local
# edit .env.local and fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev
```
Open the printed URL and sign in with the user from step 3. If the keys are missing the app shows a friendly "missing configuration" screen instead of crashing.

Other scripts: `npm test` (vitest), `npm run build` (typecheck + production build), `npm run db:bundle` (regenerate `supabase/all.sql`).

### 7. Deploy to GitHub Pages
1. GitHub repo -> **Settings -> Secrets and variables -> Actions -> Variables** tab -> **New repository variable**. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. (They are *variables*, not secrets: the anon key is public by design.)
2. **Settings -> Pages -> Source: GitHub Actions**.
3. Push to `main` (or run the workflow from the Actions tab). The workflow in `.github/workflows/deploy.yml` runs tests, builds, and publishes. The site is served at `https://<you>.github.io/finance-tracker/`.

---

## How it works

### Default categories
On first login the app calls the `ensure_default_categories()` database function (from a `SeedGate` component, once per session). It is atomic and idempotent: it inserts your `user_settings` row, and only if that insert actually created a row does it seed categories. If the call fails the app tells you the migrations probably have not been run.

Defaults come from the budget sheet:
- **Expense:** Rent, Utilities, Parking, Food + Drinks, Household, Car Payment, Car Insurance, Gas, VA Car Tax, Random + Golf, Gifts, Health, Other
- **Income:** Salary, Bonus, Other Income
- **Savings / reserves:** 401(k), HSA, Emergency Fund, Korea, Car Maintenance, Concert / Travel / Hobby, Brokerage, HYSA

Concert / Travel / Hobby is a *savings reserve* (built up in the HYSA), like Emergency and Korea: its monthly target is money you set aside, and trips are paid out of its fund with a **Withdraw**. If you already ran an older `all.sql`, run `supabase/migrations/0005_travel_to_savings.sql` once to move it. Edit categories in **Settings**.

### Money and balances
Money is stored as integer cents. **Net worth and balances come only from account snapshots** (latest snapshot per account carried forward; assets minus liabilities, with liabilities stored as positive amounts owed). Transactions never change account balances, so there are no running balances. Record a $0 snapshot when you close an account.

### Income, spending, savings and savings rate
Only `posted` transactions count (skipped ones do not), and transfers are ignored everywhere.
- **Spending** = sum of expenses.
- **Savings** = sum of savings transactions, including payroll deductions (401(k), HSA).
- **Income** = income transactions **+ payroll savings**. Net pay is deposited to checking, and payroll deductions never appear as income transactions, so adding them back keeps `income - spending - savings` consistent. The Income card shows "incl. $X payroll savings".
- **Savings rate** = savings / income, or "-" when income is 0.
- Bonuses are shown separately ("Bonus $X . Other $Y"). The dashboard toggle **Exclude one-time income** drops income whose type is `bonus` or `other`; a missing income type counts as recurring.
- Payroll savings do not change the checking balance (balances only come from snapshots); they are simply part of the income definition above.

### Budgets = your paycheck plan
**Budgets** holds monthly targets for expense *and* savings categories (saved on blur; empty or 0 deletes the row). The header shows planned income (default $5,436 = 2 paychecks, editable) minus all targets = **Buffer** (your sheet gives $466). "Load starter plan" fills your sheet's numbers into empty targets, and "Copy last month" fills only empty targets. For savings lines, "saved" is the larger of savings transactions and contributions to the linked fund that month (so a savings transaction that also creates a fund contribution is not double counted).

### Funds: principal vs interest
Funds are virtual buckets inside a real account, decoupled from transactions (except the optional "Also add to fund" checkbox when adding a savings transaction whose category is linked to a fund).
- contribution -> principal; interest -> interest (negative = loss); adjustment -> signed change to principal.
- **Withdrawals are split proportionally** between principal and interest by the fund's current mix. If interest is zero or negative the whole withdrawal comes from principal.
- Each card shows true balance, principal, interest, lifetime in/out, target progress, and this month's contributions against the monthly goal (the linked category's budget target, else the fund's own monthly goal).
- **Reconcile** records the real account balance as a snapshot for today. *Unassigned interest* = real balance - sum of that account's fund balances; "Assign to fund" turns it into an `interest` entry (or `adjustment` if negative).

### Recurring items
A rule has one or more lines (e.g. a paycheck: net pay income + 401(k) + HSA, all marked payroll). Frequencies: monthly, semimonthly (two days; days past month end clamp to the last day, 31 = "Last day"), and biweekly (every 14 days from an anchor date; some months have 3).
- When you view a month (current or past), the app creates that month's occurrences with an idempotent upsert keyed on `(recurring_rule_id, occurrence_key)` where the key is `date:lineId`. Future months are never generated.
- Saving a rule backfills from its start month to now (max 36 months), skipping months that already have generated rows for that rule.
- **Exclude** marks an occurrence `skipped`; it is never regenerated. **Restore** brings it back. Deleting a generated transaction also just marks it skipped.
- Pause = `active=false`; End = `end_date=today`; Delete keeps its transactions.
- Edits only affect occurrences that have not been generated yet. If you change a schedule, the current month can end up with both old and new dates; exclude the old ones.

### Extra paycheck
With 2 paychecks budgeted per month, a 3rd payroll date in a month is the **extra paycheck**. The dashboard shows it as "Extra paycheck: $X . $Y unallocated". Allocate it manually or with "Apply suggested split" (configure the split in **Settings**; fund rows create fund contributions).

### Runway (pre-paycheck tracker)
On the **Runway** page set your first paycheck date, a tracking start date, the leftover target, and an estimated monthly living cost. Add planned one-offs (trips, moving, deposits).
- **Starting balance** = the liquid balance (accounts flagged "liquid": checking, HYSA, brokerage by default, so stocks count) recorded on the tracking start date. It stays fixed; later snapshots do not change it (the page shows the latest recorded balance for comparison).
- **Projected leftover** = starting balance - **all** items you add (paid or not) - living cost prorated (monthly x 12 / 365 per day) from the start date to the paycheck date. "Safe to spend" = projected - target.
- Add items as they happen (flights, hotels, shopping, moving). Each one lowers the projected leftover immediately. The "paid" checkbox only marks what has already happened; it does not change the projection.
- It also compares actual expense transactions since the start date with elapsed living costs + paid items.
- If you leave the start date blank it defaults to the date of your newest liquid balance.

---

## Notes and assumptions
- The paycheck date was only specified as February 2027, so it is left blank; set the exact date on the Runway page.
- Budget tracking, the app, and RLS could not be tested against a live Supabase project from the development environment. The SQL was validated locally against an in-memory Postgres (PGlite) with a stubbed `auth` schema, including RLS isolation and the seed function.
- Edit the planned monthly income on the Budgets page; it defaults to $5,436.
