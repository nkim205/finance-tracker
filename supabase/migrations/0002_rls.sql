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
