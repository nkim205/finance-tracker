-- 0004_grants.sql: let signed-in users reach the tables through the API.
-- RLS (0002/0003) still limits every query to the user's own rows.
-- Newer Supabase projects no longer grant privileges on new public tables automatically.
-- Safe to run more than once. The anon role gets nothing.

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on function public.ensure_default_categories() to authenticated;

alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
