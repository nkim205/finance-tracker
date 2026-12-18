-- ===== 0001_schema.sql =====
-- 0001_schema.sql: tables and indexes.
-- Money is stored as integer cents. Every table is owned by a user (user_id).

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('checking','hysa','brokerage','retirement','hsa','credit_card','loan','other')),
  is_asset boolean not null default true,
  include_in_runway boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('expense','income','savings')),
  color text not null default '#64748b',
  sort_order integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, kind, name)
);

create table public.recurring_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  frequency text not null check (frequency in ('monthly','semimonthly','biweekly')),
  day_of_month integer check (day_of_month between 1 and 31),
  day_of_month_2 integer check (day_of_month_2 between 1 and 31),
  anchor_date date,
  start_date date not null,
  end_date date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint recurring_rules_fields check (
    (frequency = 'monthly' and day_of_month is not null)
    or (frequency = 'semimonthly' and day_of_month is not null and day_of_month_2 is not null)
    or (frequency = 'biweekly' and anchor_date is not null)
  )
);

create table public.recurring_rule_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rule_id uuid not null references public.recurring_rules(id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0),
  kind text not null check (kind in ('expense','income','savings')),
  category_id uuid references public.categories(id) on delete set null,
  account_id uuid references public.accounts(id) on delete set null,
  is_payroll boolean not null default false,
  created_at timestamptz not null default now()
);
create index recurring_rule_lines_rule_idx on public.recurring_rule_lines (rule_id);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date date not null,
  amount_cents bigint not null check (amount_cents > 0),
  kind text not null check (kind in ('expense','income','savings','transfer')),
  category_id uuid references public.categories(id) on delete set null,
  account_id uuid references public.accounts(id) on delete set null,
  note text,
  income_type text check (income_type in ('recurring','bonus','other')),
  is_payroll boolean not null default false,
  recurring_rule_id uuid references public.recurring_rules(id) on delete set null,
  occurrence_key text,
  status text not null default 'posted' check (status in ('posted','skipped')),
  created_at timestamptz not null default now(),
  unique (recurring_rule_id, occurrence_key)
);
create index transactions_user_date_idx on public.transactions (user_id, date);
create index transactions_category_idx on public.transactions (category_id);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month date not null,
  category_id uuid not null references public.categories(id) on delete cascade,
  target_cents bigint not null check (target_cents > 0),
  created_at timestamptz not null default now(),
  unique (user_id, month, category_id)
);
create index budgets_month_idx on public.budgets (user_id, month);

create table public.funds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  account_id uuid references public.accounts(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  target_cents bigint,
  monthly_goal_cents bigint,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.fund_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fund_id uuid not null references public.funds(id) on delete cascade,
  date date not null,
  amount_cents bigint not null check (amount_cents <> 0), -- signed
  type text not null check (type in ('contribution','withdrawal','interest','adjustment')),
  note text,
  created_at timestamptz not null default now()
);
create index fund_entries_fund_idx on public.fund_entries (fund_id, date);

create table public.account_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid not null references public.accounts(id) on delete cascade,
  date date not null,
  balance_cents bigint not null, -- liabilities are stored as positive amounts owed
  created_at timestamptz not null default now(),
  unique (user_id, account_id, date)
);

-- One-off planned spending before the first paycheck (trips, moving, deposits...).
create table public.planned_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  date date not null,
  amount_cents bigint not null check (amount_cents > 0),
  category_id uuid references public.categories(id) on delete set null,
  paid boolean not null default false,
  created_at timestamptz not null default now()
);

-- How an "extra" (3rd) paycheck in a month was assigned.
create table public.extra_allocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month date not null,
  label text not null,
  amount_cents bigint not null check (amount_cents > 0),
  fund_id uuid references public.funds(id) on delete set null,
  fund_entry_id uuid references public.fund_entries(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index extra_allocations_month_idx on public.extra_allocations (user_id, month);

-- ===== 0002_rls.sql =====
-- 0002_rls.sql: row level security. Each user only sees and writes their own rows.

do $$
declare
  t text;
begin
  foreach t in array array[
    'accounts', 'categories', 'recurring_rules', 'recurring_rule_lines',
    'transactions', 'budgets', 'funds', 'fund_entries',
    'account_snapshots', 'planned_expenses', 'extra_allocations'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_owner', t
    );
  end loop;
end $$;

-- ===== 0003_seed_defaults.sql =====
-- 0003_seed_defaults.sql: per-user settings + default category seeding.

create table public.user_settings (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  categories_seeded_at timestamptz not null default now(),
  first_paycheck_date date,
  runway_start_date date,
  runway_target_cents bigint not null default 500000,
  runway_monthly_living_cents bigint not null default 0,
  plan_income_cents bigint not null default 543600,
  extra_split jsonb not null default '[]'::jsonb
);

alter table public.user_settings enable row level security;
create policy user_settings_owner on public.user_settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Called once after login. Atomic and idempotent: categories are only seeded
-- if this call is the one that created the user_settings row.
create or replace function public.ensure_default_categories()
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  inserted_id uuid;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  insert into user_settings (user_id) values (uid)
  on conflict (user_id) do nothing
  returning user_id into inserted_id;

  if inserted_id is null then
    return false; -- already seeded
  end if;

  insert into categories (user_id, name, kind, color, sort_order)
  select uid, v.name, v.kind, v.color, v.ord
  from (values
    ('Rent', 'expense', '#6366f1', 1),
    ('Utilities', 'expense', '#0ea5e9', 2),
    ('Parking', 'expense', '#64748b', 3),
    ('Food + Drinks', 'expense', '#f97316', 4),
    ('Household', 'expense', '#14b8a6', 5),
    ('Car Payment', 'expense', '#8b5cf6', 6),
    ('Car Insurance', 'expense', '#a855f7', 7),
    ('Gas', 'expense', '#eab308', 8),
    ('VA Car Tax', 'expense', '#78716c', 9),
    ('Random + Golf', 'expense', '#22c55e', 10),
    ('Gifts', 'expense', '#f43f5e', 11),
    ('Health', 'expense', '#ef4444', 12),
    ('Other', 'expense', '#94a3b8', 13),
    ('Salary', 'income', '#16a34a', 1),
    ('Bonus', 'income', '#65a30d', 2),
    ('Other Income', 'income', '#0d9488', 3),
    ('401(k)', 'savings', '#2563eb', 1),
    ('HSA', 'savings', '#0891b2', 2),
    ('Emergency Fund', 'savings', '#dc2626', 3),
    ('Korea', 'savings', '#db2777', 4),
    ('Car Maintenance', 'savings', '#7c3aed', 5),
    ('Concert / Travel / Hobby', 'savings', '#ec4899', 6),
    ('Brokerage', 'savings', '#059669', 7),
    ('HYSA', 'savings', '#0284c7', 8)
  ) as v(name, kind, color, ord);

  return true;
end;
$$;

revoke execute on function public.ensure_default_categories() from public, anon;
grant execute on function public.ensure_default_categories() to authenticated;

-- ===== 0004_grants.sql =====
-- 0004_grants.sql: let signed-in users reach the tables through the API.
-- RLS (0002/0003) still limits every query to the user's own rows.
-- Newer Supabase projects no longer grant privileges on new public tables automatically.
-- Safe to run more than once. The anon role gets nothing.

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.ensure_default_categories() to authenticated;

alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;

-- ===== 0005_travel_to_savings.sql =====
-- 0005_travel_to_savings.sql: "Concert / Travel / Hobby" is a savings reserve (built up in the HYSA),
-- not an expense category. New installs already seed it as savings (0003); this fixes existing users.
-- Safe to run more than once. Existing transactions are left untouched.

update public.categories c
set kind = 'savings',
    sort_order = coalesce(
      (select max(s.sort_order) from public.categories s where s.user_id = c.user_id and s.kind = 'savings'), 0
    ) + 1
where c.name = 'Concert / Travel / Hobby'
  and c.kind = 'expense'
  and not exists (
    select 1 from public.categories x
    where x.user_id = c.user_id and x.kind = 'savings' and x.name = c.name
  );

-- ===== 0006_signed_amounts.sql =====
-- 0006_signed_amounts.sql: transactions and runway items may be negative (refunds, gifts, cash on hand).
-- A negative expense lowers spending; a negative runway item raises the projected leftover.
-- Zero is still rejected. Safe to run more than once.

alter table public.transactions drop constraint if exists transactions_amount_cents_check;
alter table public.transactions add constraint transactions_amount_cents_check check (amount_cents <> 0);

alter table public.planned_expenses drop constraint if exists planned_expenses_amount_cents_check;
alter table public.planned_expenses add constraint planned_expenses_amount_cents_check check (amount_cents <> 0);
