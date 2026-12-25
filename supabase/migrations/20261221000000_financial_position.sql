-- Financial position report: the figures the app does not keep, typed in by the owner for the
-- end of a month on the Financial position page.
--
--   cash_bank  cash in hand and in the bank (below 0 when the bank account is overdrawn)
--   machinery  machinery and manufacturing containers
--   prepaid    paid in advance and not used up yet at the month end (advance rent and the like): an asset
--
-- Stock, and empty drums and cans (packing material), come from the month's stock count.
--
-- A month without its own row uses the latest month entered before it.
--
-- Run after 20261217010000_push_subscriptions.sql. Safe to run more than once.

create table if not exists month_end_figures (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references profiles (id) on delete cascade,
  month       date not null check (extract(day from month) = 1), -- first day of the month
  cash_bank   numeric(14,2) not null default 0,
  machinery   numeric(14,2) not null default 0 check (machinery >= 0),
  prepaid     numeric(14,2) not null default 0 check (prepaid >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (owner_id, month)
);

-- For a database that ran this file before prepaid was added
alter table month_end_figures add column if not exists prepaid numeric(14,2) not null default 0 check (prepaid >= 0);

alter table month_end_figures enable row level security;

drop policy if exists "Own ledger, admins all ledgers" on month_end_figures;
create policy "Own ledger, admins all ledgers" on month_end_figures for all to authenticated
  using ((owner_id = (select auth.uid()) and (select public.is_active_user())) or (select public.is_admin()))
  with check ((owner_id = (select auth.uid()) and (select public.is_active_user())) or (select public.is_admin()));

revoke all on month_end_figures from anon;
grant select, insert, update, delete on month_end_figures to authenticated;

-- Lets the app see the new table straight away
notify pgrst, 'reload schema';
