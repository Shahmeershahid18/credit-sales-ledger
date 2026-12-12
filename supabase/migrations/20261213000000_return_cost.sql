-- Cost of returned goods, saved with a customer return.
--
-- payments (method = 'return') get return_cost_rate: what one unit of the returned goods
-- cost you, in the return's unit. The return form fills it in (the linked sale's cost, else
-- the product's latest cost on the return date) and it can be changed. The profit a return
-- takes back is its amount less quantity x this cost. Returns without it keep using the
-- automatic cost, so nothing changes for them until they are edited and saved.
--
-- Like a sale's cost, it is never shown on the customer's ledger or statement.
--
-- Run after 20261212000000_return_details.sql. Safe to run more than once.

alter table payments add column if not exists return_cost_rate numeric(14,2);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payments_return_cost_check') then
    alter table payments add constraint payments_return_cost_check check (
      return_cost_rate is null or (return_cost_rate >= 0 and method = 'return')
    );
  end if;
end $$;
