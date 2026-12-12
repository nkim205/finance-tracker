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
