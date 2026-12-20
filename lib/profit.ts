import {
  BusinessEntry,
  BusinessEntryKind,
  CreditSale,
  CustomerMargin,
  CustomerPrice,
  CustomerPriceRow,
  ItemMargin,
  Material,
  Payment,
  ProfitMonth,
  ProfitSummary,
  ProfitSummaryCustomer,
  ProfitSummaryLine,
  ProfitSummaryReturn,
  QuantityTotal,
  StockCount,
} from './types';
import { shiftMonth, unitGroup } from './format';

// Profit and loss, worked out the same way in demo mode and live mode.
//
// Cost of goods sold (what the goods sold in a month cost you):
//   * 'stock':    opening stock + purchases − closing stock, when the month and the month
//                 before both have a stock count. Exact: it includes waste and every cost
//                 that went into stock.
//   * 'estimate': quantity sold × the cost, until the month is counted. The cost saved with
//                 the sale wins. A sale without one uses, in this order: the customer's own
//                 cost price, the nearest earlier cost saved with a sale of that product (costs
//                 change by date), the general cost price, the nearest later saved cost.
// Customer returns lower sales (and their cost, in the estimate); vendor returns lower
// purchases. Opening balances are not sales or purchases. Owner investment and
// withdrawals are not income or expenses, and neither is buying an asset. Money paid in
// advance (e.g. 8 months' rent) becomes its category's expense in equal parts, one each
// month from the month it was paid (`advanceUsedIn`).

export type ProfitSale = Pick<
  CreditSale,
  'id' | 'customer_id' | 'kind' | 'sale_date' | 'material' | 'quantity' | 'unit' | 'rate' | 'amount' | 'is_opening' | 'cost_rate'
>;
// method 'return' only; the details (product, quantity, rate) are there when they were entered
export type ProfitReturn = Pick<Payment, 'customer_id' | 'kind' | 'payment_date' | 'amount' | 'sale_id' | 'is_opening'> &
  Partial<Pick<Payment, 'id' | 'return_material' | 'return_quantity' | 'return_unit' | 'return_rate' | 'return_cost_rate'>>;
/** A cost saved with a sale: the product's cost on that date */
export type CostPoint = { customer_id: string; material: string; unit: string; date: string; cost: number };
export type ProfitEntry = Pick<BusinessEntry, 'kind' | 'entry_date' | 'amount' | 'category'> & { months?: number | null };
export type ProfitCount = Pick<StockCount, 'month' | 'total'>;
export type ProfitCost = Pick<Material, 'name' | 'unit' | 'cost_price'>;
export type ProfitCustomerCost = Pick<CustomerPrice, 'customer_id' | 'material' | 'unit' | 'cost_price'>;

export type ProfitInputs = {
  sales: ProfitSale[]; // sales and purchases (both kinds)
  returns: ProfitReturn[]; // customer and vendor returns
  entries: ProfitEntry[]; // dated in the months, and advances paid before them
  counts: ProfitCount[];
  materials: ProfitCost[];
  customerCosts: ProfitCustomerCost[]; // customers' own cost prices
  costHistory?: CostPoint[]; // every cost saved with a sale (any date); taken from `sales` when left out
};

/** Wording for each kind of business entry */
export const ENTRY_TERMS: Record<BusinessEntryKind, { label: string; one: string; hint: string; save: string }> = {
  expense: {
    label: 'Expense',
    one: 'expense',
    hint: 'Rent, salaries, bills and other running costs. Lowers your net profit.',
    save: 'Save expense',
  },
  investment: {
    label: 'Investment',
    one: 'investment',
    hint: 'Money you put into the business. It is your capital, not income, so profit does not change.',
    save: 'Save investment',
  },
  withdrawal: {
    label: 'Withdrawal',
    one: 'withdrawal',
    hint: 'Money you take out of the business for yourself. It is not an expense, so profit does not change.',
    save: 'Save withdrawal',
  },
  asset: {
    label: 'Asset',
    one: 'asset',
    hint: 'Machinery, containers and other things the business owns. Shown on the balance sheet; profit does not change.',
    save: 'Save asset',
  },
  advance: {
    label: 'Advance',
    one: 'advance',
    hint: 'Paid ahead for later months, like 8 months’ rent. Each month from the month you paid, one part of it counts as an expense; the rest is on the balance sheet.',
    save: 'Save advance',
  },
};

const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;

/** The part of an advance used in each month it covers: equal parts, the last one taking what rounding left */
function advanceParts(e: ProfitEntry): { first: number; parts: number[] } {
  const n = Math.max(1, Math.round(Number(e.months) || 1));
  const amount = Number(e.amount);
  const part = Math.round((amount / n) * 100) / 100;
  const parts = Array.from({ length: n }, (_, i) => (i < n - 1 ? part : Math.round((amount - part * (n - 1)) * 100) / 100));
  return { first: monthIndex(e.entry_date.slice(0, 7)), parts };
}

/** How much of an advance became an expense in `period` (a month YYYY-MM or a year YYYY) */
export function advanceUsedIn(e: ProfitEntry, period: string): number {
  if (e.kind !== 'advance') return 0;
  const { first, parts } = advanceParts(e);
  const from = /^\d{4}$/.test(period) ? Number(period) * 12 : monthIndex(period);
  const to = /^\d{4}$/.test(period) ? from + 11 : from;
  return parts.reduce((sum, p, i) => (first + i >= from && first + i <= to ? sum + p : sum), 0);
}

/** What is left of an advance at the end of `month` (YYYY-MM), and the months it still covers */
export function advanceLeftAfter(e: ProfitEntry, month: string): { amount: number; months: number } {
  const { first, parts } = advanceParts(e);
  const used = Math.max(0, Math.min(parts.length, monthIndex(month) - first + 1));
  return { amount: Math.round(parts.slice(used).reduce((a, b) => a + b, 0) * 100) / 100, months: parts.length - used };
}

const nameKey = (name: string) => name.trim().toLowerCase();
const inMonth = (date: string, month: string) => date.startsWith(`${month}-`);
const total = <T>(items: T[], pick: (x: T) => number) => items.reduce((s, x) => s + pick(x), 0);

/** `qty` in unit `from` expressed in unit `to` (kg ↔ ton), or null when they cannot be compared */
export function convertQuantity(qty: number, from: string, to: string): number | null {
  if (nameKey(from) === nameKey(to)) return qty;
  const a = unitGroup(from);
  const b = unitGroup(to);
  return a.key === b.key ? (qty * a.factor) / b.factor : null;
}

/**
 * Cost prices: each customer's own, the general ones of the saved products, and every
 * cost saved with a sale, by product and date
 */
export type CostBook = {
  general: Map<string, ProfitCost>;
  customer: Map<string, { unit: string; cost_price: number }>;
  history: Map<string, CostPoint[]>; // by product, oldest first
};

const customerKey = (customerId: string, material: string) => `${customerId}|${nameKey(material)}`;

/** Costs saved with sales, from a list of sales */
export function costPoints(sales: Pick<ProfitSale, 'customer_id' | 'kind' | 'sale_date' | 'material' | 'unit' | 'is_opening' | 'cost_rate'>[]): CostPoint[] {
  return sales
    .filter((s) => s.kind === 'customer' && !s.is_opening && s.cost_rate !== null && s.cost_rate !== undefined)
    .map((s) => ({ customer_id: s.customer_id, material: s.material, unit: s.unit, date: s.sale_date, cost: Number(s.cost_rate) }));
}

export function costBook(materials: ProfitCost[], customerCosts: ProfitCustomerCost[] = [], history: CostPoint[] = []): CostBook {
  const customer = new Map<string, { unit: string; cost_price: number }>();
  for (const c of customerCosts) {
    if (c.cost_price !== null && c.cost_price !== undefined) {
      customer.set(customerKey(c.customer_id, c.material), { unit: c.unit, cost_price: Number(c.cost_price) });
    }
  }
  const byProduct = new Map<string, CostPoint[]>();
  for (const p of history) byProduct.set(nameKey(p.material), [...(byProduct.get(nameKey(p.material)) ?? []), p]);
  for (const list of byProduct.values()) list.sort((a, b) => a.date.localeCompare(b.date));
  return { general: new Map(materials.map((m) => [nameKey(m.name), m])), customer, history: byProduct };
}

/** Where a cost came from: saved with the sale, a cost price, or carried from another sale's saved cost */
export type CostSource = 'saved' | 'price' | 'carried' | 'later';

/**
 * The cost of one unit (in `unit`) of a customer's product on `date`, when the sale itself
 * has none: their own cost price, else the nearest earlier saved cost of the product (the
 * same customer's when two are on the same day), else the general cost price, else the
 * nearest later saved cost
 */
export function unitCostOn(
  customerId: string,
  material: string,
  unit: string,
  date: string,
  book: CostBook
): { value: number; source: CostSource; date?: string } | null {
  const own = book.customer.get(customerKey(customerId, material));
  const ownValue = own ? pricePer(own.cost_price, own.unit, unit) : null;
  if (ownValue !== null) return { value: ownValue, source: 'price' };

  const points = (book.history.get(nameKey(material)) ?? [])
    .map((p) => ({ ...p, value: pricePer(p.cost, p.unit, unit) }))
    .filter((p): p is CostPoint & { value: number } => p.value !== null);
  const earlier = points.filter((p) => p.date <= date);
  if (earlier.length) {
    const lastDate = earlier[earlier.length - 1].date;
    const sameDay = earlier.filter((p) => p.date === lastDate);
    return { value: (sameDay.find((p) => p.customer_id === customerId) ?? sameDay[sameDay.length - 1]).value, source: 'carried', date: lastDate };
  }

  const product = book.general.get(nameKey(material));
  const general = product && product.cost_price !== null && product.cost_price !== undefined ? pricePer(Number(product.cost_price), product.unit, unit) : null;
  if (general !== null) return { value: general, source: 'price' };

  const later = points.find((p) => p.date > date);
  return later ? { value: later.value, source: 'later', date: later.date } : null;
}

/** The cost of one unit of a sale: the cost saved with it, else as `unitCostOn` finds it on the sale date */
export function saleUnitCost(
  sale: Pick<ProfitSale, 'customer_id' | 'material' | 'unit' | 'sale_date' | 'cost_rate'>,
  book: CostBook
): { value: number; source: CostSource } | null {
  if (sale.cost_rate !== null && sale.cost_rate !== undefined) return { value: Number(sale.cost_rate), source: 'saved' };
  return unitCostOn(sale.customer_id, sale.material, sale.unit, sale.sale_date, book);
}

type LinkedSale = Pick<ProfitSale, 'customer_id' | 'material' | 'unit' | 'sale_date' | 'cost_rate' | 'rate'>;

/** Where a return's unit cost came from: saved with the return, the linked sale, or as `unitCostOn` finds it */
export type ReturnCostSource = 'return' | 'sale' | CostSource;

/**
 * What one unit of a detailed return's goods (product, quantity) cost you, in the return's
 * unit: the cost saved with the return, else the linked sale's unit cost when it is that
 * product, else the product's cost on the return date. Null without details or a cost.
 */
export function returnUnitCost(
  r: Pick<ProfitReturn, 'customer_id' | 'payment_date' | 'sale_id' | 'return_material' | 'return_quantity' | 'return_unit' | 'return_cost_rate'>,
  book: CostBook,
  salesById: Map<string, LinkedSale>
): { value: number; source: ReturnCostSource; date?: string } | null {
  if (!r.return_material || !r.return_quantity) return null;
  if (r.return_cost_rate !== null && r.return_cost_rate !== undefined) return { value: Number(r.return_cost_rate), source: 'return' };
  const unit = r.return_unit || 'kg';
  const sale = r.sale_id ? salesById.get(r.sale_id) : undefined;
  if (sale && nameKey(sale.material) === nameKey(r.return_material)) {
    const c = saleUnitCost(sale, book);
    const value = c ? pricePer(c.value, sale.unit, unit) : null;
    if (value !== null) return { value, source: 'sale', date: sale.sale_date };
  }
  return unitCostOn(r.customer_id, r.return_material, unit, r.payment_date, book);
}

/** What the goods of a detailed return cost you in all (quantity × unit cost); null without details or a cost */
export function returnCost(r: ProfitReturn, book: CostBook, salesById: Map<string, LinkedSale>): number | null {
  const c = returnUnitCost(r, book, salesById);
  return c ? Number(r.return_quantity) * c.value : null;
}

/**
 * The profit a customer return takes back. The same rule is used by the profit page, the
 * customer margins and the profit summary PDF:
 * - a detailed return (product and quantity): its amount less what those goods cost you
 *   (null when the product has no cost anywhere: its sales counted no profit either)
 * - else the linked sale's margin share of the amount
 * - else the customer's margin share on their costed sales that month (`customerShare`)
 * - else null: unknown, so no profit is taken back
 */
export function returnProfitBack(
  r: ProfitReturn,
  book: CostBook,
  salesById: Map<string, LinkedSale>,
  customerShare: number | null
): number | null {
  const amount = Number(r.amount);
  if (r.return_material && r.return_quantity) {
    const cost = returnCost(r, book, salesById);
    return cost === null ? null : amount - cost;
  }
  const sale = r.sale_id ? salesById.get(r.sale_id) : undefined;
  if (sale && Number(sale.rate) > 0) {
    const c = saleUnitCost(sale, book);
    if (c) return (amount * (Number(sale.rate) - c.value)) / Number(sale.rate);
  }
  return customerShare === null ? null : amount * customerShare;
}

/** The cost price used for a customer's sale of a product: theirs, else the general one */
export function costPriceFor(customerId: string, material: string, book: CostBook): { unit: string; cost_price: number; own: boolean } | null {
  const own = book.customer.get(customerKey(customerId, material));
  if (own) return { ...own, own: true };
  const product = book.general.get(nameKey(material));
  if (!product || product.cost_price === null || product.cost_price === undefined) return null;
  return { unit: product.unit, cost_price: Number(product.cost_price), own: false };
}

/** What a sale cost you (see `saleUnitCost`); null without any usable cost */
export function saleCost(sale: Pick<ProfitSale, 'customer_id' | 'material' | 'quantity' | 'unit' | 'sale_date' | 'cost_rate'>, book: CostBook): number | null {
  const c = saleUnitCost(sale, book);
  return c ? Number(sale.quantity) * c.value : null;
}

/** Profit for each month in `months` (YYYY-MM, any order) */
export function buildProfitMonths(months: string[], input: ProfitInputs): ProfitMonth[] {
  const costs = costBook(input.materials, input.customerCosts, input.costHistory ?? costPoints(input.sales));
  const counts = new Map(input.counts.map((c) => [c.month, Number(c.total)]));
  const salesById = new Map(input.sales.map((s) => [s.id, s]));

  return months.map((month) => {
    const bills = input.sales.filter((s) => !s.is_opening && inMonth(s.sale_date, month));
    const sold = bills.filter((s) => s.kind === 'customer');
    const bought = bills.filter((s) => s.kind === 'vendor');
    const returns = input.returns.filter((r) => !r.is_opening && inMonth(r.payment_date, month));
    const customerReturns = returns.filter((r) => r.kind === 'customer');
    const entries = input.entries.filter((e) => inMonth(e.entry_date, month));

    const sales = total(sold, (s) => Number(s.amount));
    const returned = total(customerReturns, (r) => Number(r.amount));
    const purchases = total(bought, (s) => Number(s.amount));
    const vendorReturns = total(
      returns.filter((r) => r.kind === 'vendor'),
      (r) => Number(r.amount)
    );

    // Estimate: sales at their cost. A sale without any cost counts no profit (its cost is
    // taken as its amount); those products are listed. Same rule as the profit summary PDF.
    let estimate = 0;
    const uncosted = new Map<string, { name: string; amount: number }>();
    const byCustomer = new Map<string, { sales: number; cost: number }>();
    for (const s of sold) {
      const cost = saleCost(s, costs);
      if (cost === null) {
        const u = uncosted.get(nameKey(s.material)) ?? { name: s.material.trim(), amount: 0 };
        u.amount += Number(s.amount);
        uncosted.set(nameKey(s.material), u);
        estimate += Number(s.amount);
      } else {
        estimate += cost;
        const c = byCustomer.get(s.customer_id) ?? { sales: 0, cost: 0 };
        c.sales += Number(s.amount);
        c.cost += cost;
        byCustomer.set(s.customer_id, c);
      }
    }
    // Goods returned by customers come back at their amount less the profit they take back
    for (const r of customerReturns) {
      const c = byCustomer.get(r.customer_id);
      const back = returnProfitBack(r, costs, salesById, c && c.sales > 0 ? (c.sales - c.cost) / c.sales : null) ?? 0;
      estimate -= Number(r.amount) - back;
    }

    const openingStock = counts.get(shiftMonth(month, -1)) ?? null;
    const closingStock = counts.get(month) ?? null;
    const netSales = sales - returned;
    const netPurchases = purchases - vendorReturns;
    const method: ProfitMonth['method'] = openingStock !== null && closingStock !== null ? 'stock' : 'estimate';
    const costOfSales = method === 'stock' ? openingStock! + netPurchases - closingStock! : estimate;
    const grossProfit = netSales - costOfSales;
    const expenses = total(expensesByCategory(month, input.entries), (c) => c.amount);

    return {
      month,
      sales,
      customerReturns: returned,
      netSales,
      purchases,
      vendorReturns,
      netPurchases,
      openingStock,
      closingStock,
      method,
      costOfSales,
      estimatedCost: estimate,
      uncosted: [...uncosted.values()].sort((a, b) => b.amount - a.amount),
      grossProfit,
      expenses,
      netProfit: grossProfit - expenses,
      invested: total(
        entries.filter((e) => e.kind === 'investment'),
        (e) => Number(e.amount)
      ),
      withdrawn: total(
        entries.filter((e) => e.kind === 'withdrawal'),
        (e) => Number(e.amount)
      ),
    };
  });
}

/** Each product sold in `month`: quantity, sales, cost at its cost price and margin */
export function buildItemMargins(month: string, sales: ProfitSale[], costs: CostBook): ItemMargin[] {
  const items = new Map<string, ItemMargin & { complete: boolean; unitCosts: Set<number> }>();

  for (const s of sales) {
    if (s.kind !== 'customer' || s.is_opening || !inMonth(s.sale_date, month)) continue;
    const key = nameKey(s.material);
    const product = costs.general.get(key);
    const item = items.get(key) ?? {
      key,
      name: product?.name ?? s.material.trim(),
      unit: product?.unit ?? s.unit,
      quantity: 0,
      sales: 0,
      costPrice: product?.cost_price ?? null,
      costVaries: false,
      cost: 0,
      complete: true,
      unitCosts: new Set<number>(),
    };
    const qty = convertQuantity(Number(s.quantity), s.unit, item.unit);
    item.quantity += qty ?? 0;
    item.sales += Number(s.amount);
    const cost = saleCost(s, costs);
    if (cost === null) item.complete = false;
    else {
      item.cost = (item.cost ?? 0) + cost;
      if (qty) item.unitCosts.add(Math.round((cost / qty) * 100) / 100);
    }
    items.set(key, item);
  }

  return [...items.values()]
    // One cost per unit across its sales is shown; different costs (by customer or by date) are "varies"
    .map(({ complete, unitCosts, ...item }) => ({
      ...item,
      costPrice: unitCosts.size === 1 ? [...unitCosts][0] : item.costPrice,
      costVaries: unitCosts.size > 1,
      cost: complete ? item.cost : null,
    }))
    .sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name));
}

/**
 * Each customer's sales in `month` (after their returns), what those goods cost at the cost
 * prices (theirs first) and the margin. Sales without a cost price are counted apart.
 */
export function buildCustomerMargins(
  month: string,
  sales: ProfitSale[],
  returns: ProfitReturn[],
  book: CostBook,
  names: Map<string, string>
): CustomerMargin[] {
  const rows = new Map<string, CustomerMargin & { costedSales: number }>();
  const row = (id: string) => {
    const r = rows.get(id) ?? { id, name: names.get(id) ?? 'Unknown', sales: 0, returned: 0, cost: 0, uncosted: 0, costedSales: 0 };
    rows.set(id, r);
    return r;
  };
  for (const s of sales) {
    if (s.kind !== 'customer' || s.is_opening || !inMonth(s.sale_date, month)) continue;
    const r = row(s.customer_id);
    r.sales += Number(s.amount);
    const cost = saleCost(s, book);
    if (cost === null) r.uncosted += Number(s.amount);
    else {
      r.cost += cost;
      r.costedSales += Number(s.amount);
    }
  }
  // Returned goods come back at their amount less the profit they take back (see returnProfitBack)
  const shares = new Map([...rows.values()].map((r) => [r.id, r.costedSales > 0 ? (r.costedSales - r.cost) / r.costedSales : null]));
  const salesById = new Map(sales.map((x) => [x.id, x]));
  for (const ret of returns) {
    if (ret.kind !== 'customer' || ret.is_opening || !inMonth(ret.payment_date, month)) continue;
    const r = row(ret.customer_id);
    r.returned += Number(ret.amount);
    r.cost -= Number(ret.amount) - (returnProfitBack(ret, book, salesById, shares.get(r.id) ?? null) ?? 0);
  }
  return [...rows.values()]
    .map((r) => ({ id: r.id, name: r.name, sales: r.sales, returned: r.returned, cost: r.cost, uncosted: r.uncosted }))
    .sort((a, b) => b.sales - b.returned - (a.sales - a.returned) || a.name.localeCompare(b.name));
}

/**
 * The expenses of a month (YYYY-MM) or a year (YYYY) by category, largest first: expenses
 * dated in it, and the part of each advance used in it (as "Rent (advance)")
 */
export function expensesByCategory(period: string, entries: ProfitEntry[]): { category: string; amount: number }[] {
  const byCategory = new Map<string, { category: string; amount: number }>();
  const add = (name: string, amount: number) => {
    const row = byCategory.get(nameKey(name)) ?? { category: name, amount: 0 };
    row.amount = Math.round((row.amount + amount) * 100) / 100;
    byCategory.set(nameKey(name), row);
  };
  for (const e of entries) {
    if (e.kind === 'expense' && inMonth(e.entry_date, period)) add(e.category?.trim() || 'Other', Number(e.amount));
    const used = advanceUsedIn(e, period);
    if (used > 0) add(`${e.category?.trim() || 'Other'} (advance)`, used);
  }
  return [...byCategory.values()].sort((a, b) => b.amount - a.amount);
}

/** Stock item amounts and the count's total, rounded to paisa */
export function stockTotal(items: { quantity: number; rate: number }[]): number {
  return Math.round(total(items, (i) => i.quantity * i.rate) * 100) / 100;
}

/**
 * What the sale form fills in for one customer's product. Rate: their own sale rate, else
 * the last rate charged. Cost: their own cost price, else the cost saved with their last
 * sale of it. Either can be missing (then the general one is used).
 */
export type CustomerRate = {
  rate: { value: number; unit: string; source: 'own' | 'last'; date: string | null } | null;
  cost: { value: number; unit: string; source: 'own' | 'last'; date: string | null } | null;
};

export function toCustomerRates(rows: CustomerPriceRow[]): Record<string, CustomerRate> {
  const rates: Record<string, CustomerRate> = {};
  for (const r of rows) {
    const rate =
      r.sale_rate !== null
        ? { value: r.sale_rate, unit: r.unit, source: 'own' as const, date: null }
        : r.last_rate !== null
        ? { value: r.last_rate, unit: r.last_unit ?? r.unit, source: 'last' as const, date: r.last_date }
        : null;
    const cost =
      r.cost_price !== null
        ? { value: r.cost_price, unit: r.unit, source: 'own' as const, date: null }
        : r.last_cost !== null
        ? { value: r.last_cost, unit: r.last_cost_unit ?? r.unit, source: 'last' as const, date: r.last_cost_date }
        : null;
    if (rate || cost) rates[r.key] = { rate, cost };
  }
  return rates;
}

/** A price per `from` unit expressed per `to` unit (Rs/ton → Rs/kg), or null when they cannot be compared */
export function pricePer(value: number, from: string, to: string): number | null {
  const share = convertQuantity(1, to, from); // how many `from` units are in one `to` unit
  return share === null ? null : Math.round(value * share * 100) / 100;
}

// ---------------------------------------------------------------------------
// Month-wise profit summary: customer by customer, sale by sale
// ---------------------------------------------------------------------------

export type SummarySale = Pick<
  CreditSale,
  'id' | 'customer_id' | 'kind' | 'sale_date' | 'material' | 'quantity' | 'unit' | 'rate' | 'amount' | 'is_opening' | 'cost_rate'
>;
export type SummaryReturn = Pick<Payment, 'id' | 'customer_id' | 'kind' | 'payment_date' | 'amount' | 'sale_id' | 'is_opening'> &
  Partial<Pick<Payment, 'return_material' | 'return_quantity' | 'return_unit' | 'return_rate' | 'return_cost_rate'>>;

const round2 = (v: number) => Math.round(v * 100) / 100;

/**
 * Adds quantities up, one total per kind of unit: "50 pcs" + "5 truck" stay apart, kg and
 * tons are added together (in kg when every one is kg, else in tons)
 */
export function totalQuantity(items: { quantity: number; unit: string }[]): QuantityTotal {
  const groups = new Map<string, { quantity: number; unit: string }[]>();
  for (const i of items) {
    const key = unitGroup(i.unit).key;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  return [...groups.values()].map((group) => {
    const sameUnit = new Set(group.map((i) => nameKey(i.unit))).size === 1;
    const unit = sameUnit ? group[0].unit : unitGroup(group[0].unit).unit;
    return { value: Math.round(total(group, (i) => convertQuantity(i.quantity, i.unit, unit) ?? 0) * 1000) / 1000, unit };
  });
}

/**
 * The month's sales, customer by customer and sale by sale, with rate, cost and margin per
 * unit and the profit; then the customer returns and the profit they take back; then the
 * overall net profit after expenses. `sales` may also hold older sales that a return links to.
 */
export function buildProfitSummary(
  month: string,
  input: {
    sales: SummarySale[];
    returns: SummaryReturn[];
    materials: ProfitCost[];
    customerCosts: ProfitCustomerCost[];
    costHistory?: CostPoint[];
    expenses: number;
  },
  names: Map<string, string>
): ProfitSummary {
  const book = costBook(input.materials, input.customerCosts, input.costHistory ?? costPoints(input.sales));
  const salesById = new Map(input.sales.map((s) => [s.id, s]));
  const nameOf = (id: string) => names.get(id) ?? 'Unknown';

  const customers = new Map<string, ProfitSummaryCustomer & { costedAmount: number }>();
  const uncosted = { count: 0, amount: 0 };
  const sold = input.sales
    .filter((s) => s.kind === 'customer' && !s.is_opening && inMonth(s.sale_date, month))
    .sort((a, b) => a.sale_date.localeCompare(b.sale_date) || a.material.localeCompare(b.material));

  for (const s of sold) {
    const quantity = Number(s.quantity);
    const rate = Number(s.rate);
    const found = saleUnitCost(s, book);
    const cost = found ? round2(found.value) : null;
    const margin = cost === null ? null : round2(rate - cost);
    const line: ProfitSummaryLine = {
      id: s.id,
      product: s.material.trim(),
      date: s.sale_date,
      quantity,
      unit: s.unit,
      rate,
      cost,
      costSource: found?.source ?? null,
      margin,
      profit: margin === null ? null : round2(margin * quantity),
      amount: Number(s.amount),
    };
    const c = customers.get(s.customer_id) ?? { id: s.customer_id, name: nameOf(s.customer_id), lines: [] as ProfitSummaryLine[], quantity: [], profit: 0, costedAmount: 0 };
    c.lines.push(line);
    if (line.profit === null) {
      uncosted.count += 1;
      uncosted.amount += line.amount;
    } else {
      c.profit += line.profit;
      c.costedAmount += line.amount;
    }
    customers.set(s.customer_id, c);
  }
  for (const c of customers.values()) c.quantity = totalQuantity(c.lines);

  // Returns take back the margin on the goods: the linked sale's, else the customer's this month
  const returns: ProfitSummaryReturn[] = input.returns
    .filter((r) => r.kind === 'customer' && !r.is_opening && inMonth(r.payment_date, month))
    .sort((a, b) => a.payment_date.localeCompare(b.payment_date))
    .map((r) => {
      const amount = Number(r.amount);
      const sale = r.sale_id ? salesById.get(r.sale_id) : undefined;
      const customer = customers.get(r.customer_id);
      const back = returnProfitBack(r, book, salesById, customer && customer.costedAmount > 0 ? customer.profit / customer.costedAmount : null);
      // A detailed return: the margin on exactly what came back (amount - its cost)
      if (r.return_material && r.return_quantity) {
        const unitCost = returnUnitCost(r, book, salesById);
        return {
          id: r.id,
          customerId: r.customer_id,
          customer: nameOf(r.customer_id),
          product: r.return_material,
          date: r.payment_date,
          quantity: Number(r.return_quantity),
          unit: r.return_unit ?? null,
          rate: r.return_rate ?? null,
          cost: unitCost ? round2(unitCost.value) : null,
          costSaved: unitCost?.source === 'return',
          amount,
          profitReversed: back === null ? null : round2(back),
        };
      }
      // Without details: the linked sale's margin share, else the customer's this month
      const saleCostValue = sale ? saleUnitCost(sale, book)?.value ?? null : null;
      return {
        id: r.id,
        customerId: r.customer_id,
        customer: nameOf(r.customer_id),
        product: sale ? sale.material.trim() : r.return_material ?? null,
        date: r.payment_date,
        quantity: sale && Number(sale.rate) > 0 ? Math.round((amount / Number(sale.rate)) * 1000) / 1000 : null,
        unit: sale ? sale.unit : null,
        rate: sale ? Number(sale.rate) : null,
        cost: saleCostValue === null ? null : round2(saleCostValue),
        costSaved: false,
        amount,
        profitReversed: back === null ? null : round2(back),
      };
    });

  const list: ProfitSummaryCustomer[] = [...customers.values()]
    .map((c) => ({ id: c.id, name: c.name, lines: c.lines, quantity: c.quantity, profit: round2(c.profit) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const grossProfit = round2(total(list, (c) => c.profit));
  const returnsReversed = round2(total(returns, (r) => r.profitReversed ?? 0));
  return {
    month,
    customers: list,
    returns,
    quantity: totalQuantity(sold.map((s) => ({ quantity: Number(s.quantity), unit: s.unit }))),
    returnQuantity: totalQuantity(
      returns.filter((r) => r.quantity !== null && r.unit).map((r) => ({ quantity: r.quantity!, unit: r.unit! }))
    ),
    grossProfit,
    returnsReversed,
    expenses: input.expenses,
    netProfit: round2(grossProfit - returnsReversed - input.expenses),
    uncosted,
  };
}
