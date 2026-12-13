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
