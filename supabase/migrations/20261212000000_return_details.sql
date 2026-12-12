-- Return details: what was returned, not only its value.
--
-- payments (method = 'return') get return_material, return_quantity, return_unit and
-- return_rate. On the form the amount is quantity x rate; the details show in the ledger,
-- statements, the returns report, the quantity reports (net of returns) and the profit
-- figures (the margin on the returned goods is taken back).
--
-- Existing returns whose reason holds the details, written like
--   "Quality issue( SI Tech Lam white 83Kg@900)"
-- are filled in: product (matched to the customer's own product name), quantity, unit and
-- rate, and the reason keeps the text before the bracket ("Quality issue"). A return is only
-- changed when quantity x rate equals its amount, so nothing is guessed; the others keep
-- their reason as it is and can be completed on their edit page.
--
-- Safe to run more than once.

alter table payments add column if not exists return_material text;
alter table payments add column if not exists return_quantity numeric(14,3);
alter table payments add column if not exists return_unit text;
alter table payments add column if not exists return_rate numeric(14,2);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payments_return_details_check') then
    alter table payments add constraint payments_return_details_check check (
      (return_quantity is null or return_quantity > 0)
      and (return_rate is null or return_rate >= 0)
      and (method = 'return' or (return_material is null and return_quantity is null and return_unit is null and return_rate is null))
    );
  end if;
end $$;

-- Fill in existing returns from their reason
with parsed as (
  select
    p.id,
    p.owner_id,
    p.customer_id,
    p.kind,
    p.payment_date,
    p.amount,
    -- groups: 1 reason, 2 product, 3 quantity, 5 unit, 6 rate (an "=total" at the end is allowed)
    regexp_match(
      p.notes,
      '^\s*([^(]*)\(\s*(.*\S)\s+([0-9]+(\.[0-9]+)?)\s*([A-Za-z]*)\s*@\s*([0-9]+(\.[0-9]+)?)\s*(=\s*[0-9,.]+\s*)?\)?\s*$'
    ) as m
  from payments p
  where p.method = 'return' and p.return_material is null and p.notes is not null
),
valid as (
  select
    x.*,
    trim(x.m[1]) as reason,
    trim(x.m[2]) as product,
    x.m[3]::numeric as qty,
    nullif(lower(x.m[5]), '') as unit,
    x.m[6]::numeric as rate
  from parsed x
  where x.m is not null and abs(x.m[3]::numeric * x.m[6]::numeric - x.amount) <= 1
)
update payments p set
  return_material = coalesce(sale.material, v.product),
  return_quantity = v.qty,
  return_unit = case
    when v.unit in ('kg', 'kgs', 'kilogram', 'kilograms') then 'kg'
    when v.unit in ('ton', 'tons', 'tonne', 'tonnes', 'mt') then 'ton'
    when v.unit is null then coalesce(sale.unit, 'kg')
    else v.unit
  end,
  return_rate = v.rate,
  notes = coalesce(nullif(regexp_replace(v.reason, '[\s:,-]+$', ''), ''), 'Returned')
from valid v
left join lateral (
  -- The customer's own product with that name (or starting with it: "SI Tech yellow" -> "SI Tech yellow ink")
  select s.material, s.unit
  from credit_sales s
  where s.owner_id = v.owner_id
    and s.customer_id = v.customer_id
    and s.kind = v.kind
    and (lower(trim(s.material)) = lower(v.product) or lower(trim(s.material)) like lower(v.product) || '%')
  order by (lower(trim(s.material)) = lower(v.product)) desc, (s.sale_date <= v.payment_date) desc, s.sale_date desc
  limit 1
) sale on true
where p.id = v.id;
