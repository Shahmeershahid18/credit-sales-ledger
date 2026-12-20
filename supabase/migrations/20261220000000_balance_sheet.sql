-- Balance sheet: assets, money paid in advance, and month-end cash and bank.
--
-- 1. business_entries get two more kinds:
--      * 'asset'   machinery, containers and other things the business owns (category: what it is)
--      * 'advance' money paid ahead for later months, e.g. 8 months' rent (category: what it is for,
--                  months: how many months it covers). One part of it becomes that category's
--                  expense each month, starting in the month it was paid.
--    Neither is income or an expense when it is entered.
-- 2. cash_balances: the cash in hand and bank balance at the end of a month, typed in by the owner
--    on the Balance sheet page.
--
-- Run after 20261217010000_push_subscriptions.sql. Safe to run more than once.

-- 1. Assets and advances ---------------------------------------------------------------------

alter table business_entries drop constraint if exists business_entries_kind_check;
alter table business_entries
  add constraint business_entries_kind_check check (kind in ('expense', 'investment', 'withdrawal', 'asset', 'advance'));

alter table business_entries add column if not exists months integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'business_entries_months_check') then
    alter table business_entries
      add constraint business_entries_months_check check (months is null or (kind = 'advance' and months between 1 and 120));
  end if;
end $$;

-- 2. Month-end cash and bank -------------------------------------------------------------------

create table if not exists cash_balances (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references profiles (id) on delete cascade,
  month       date not null check (extract(day from month) = 1), -- first day of the month
  cash        numeric(14,2) not null default 0 check (cash >= 0),
  bank        numeric(14,2) not null default 0, -- below 0 when the account is overdrawn
  notes       text check (notes is null or length(notes) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner_id, month)
);

alter table cash_balances enable row level security;

drop policy if exists "Own ledger, admins all ledgers" on cash_balances;
create policy "Own ledger, admins all ledgers" on cash_balances for all to authenticated
  using ((owner_id = (select auth.uid()) and (select public.is_active_user())) or (select public.is_admin()))
  with check ((owner_id = (select auth.uid()) and (select public.is_active_user())) or (select public.is_admin()));

revoke all on cash_balances from anon;
grant select, insert, update, delete on cash_balances to authenticated;

-- Lets the app see the new column and table straight away
notify pgrst, 'reload schema';
