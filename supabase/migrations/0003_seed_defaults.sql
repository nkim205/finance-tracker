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
    ('Concert / Travel / Hobby', 'expense', '#ec4899', 10),
    ('Random + Golf', 'expense', '#22c55e', 11),
    ('Gifts', 'expense', '#f43f5e', 12),
    ('Health', 'expense', '#ef4444', 13),
    ('Other', 'expense', '#94a3b8', 14),
    ('Salary', 'income', '#16a34a', 1),
    ('Bonus', 'income', '#65a30d', 2),
    ('Other Income', 'income', '#0d9488', 3),
    ('401(k)', 'savings', '#2563eb', 1),
    ('HSA', 'savings', '#0891b2', 2),
    ('Emergency Fund', 'savings', '#dc2626', 3),
    ('Korea', 'savings', '#db2777', 4),
    ('Car Maintenance', 'savings', '#7c3aed', 5),
    ('Brokerage', 'savings', '#059669', 6),
    ('HYSA', 'savings', '#0284c7', 7)
  ) as v(name, kind, color, ord);

  return true;
end;
$$;

revoke execute on function public.ensure_default_categories() from public, anon;
grant execute on function public.ensure_default_categories() to authenticated;
