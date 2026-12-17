-- Notifications on phones: one row per phone or browser where a user turned them on.
--
-- Only the app's server (service role) reads and writes this table. Row Level Security is on
-- with no policies, so signed-in users cannot read it, not even their own rows: the endpoint
-- is the address messages are sent to.
--
-- Run after 20261217000000_stock_taking_date.sql. Safe to run more than once.

create table if not exists push_subscriptions (
  endpoint    text primary key check (length(endpoint) <= 2000),
  user_id     uuid not null references profiles (id) on delete cascade,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user on push_subscriptions (user_id);

alter table push_subscriptions enable row level security;

revoke all on push_subscriptions from anon, authenticated;
grant select, insert, update, delete on push_subscriptions to service_role;

-- Lets the app see the new table straight away
notify pgrst, 'reload schema';
