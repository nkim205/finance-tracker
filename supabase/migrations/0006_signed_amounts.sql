-- 0006_signed_amounts.sql: transactions and runway items may be negative (refunds, gifts, cash on hand).
-- A negative expense lowers spending; a negative runway item raises the projected leftover.
-- Zero is still rejected. Safe to run more than once.

alter table public.transactions drop constraint if exists transactions_amount_cents_check;
alter table public.transactions add constraint transactions_amount_cents_check check (amount_cents <> 0);

alter table public.planned_expenses drop constraint if exists planned_expenses_amount_cents_check;
alter table public.planned_expenses add constraint planned_expenses_amount_cents_check check (amount_cents <> 0);
