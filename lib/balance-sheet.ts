import type { CashBalance, StockCount } from './types';
import type { ContactKind } from './contacts';
import { nextMonthStart } from './format';
import { advanceLeftAfter, type ProfitEntry } from './profit';
import { categoryValue } from './stock';

// The balance sheet at the end of a month: what the business owns, what it owes, and the
// owner's capital. Worked out the same way in demo mode and live mode.
//
//   Assets       cash and bank (as entered for the month), what parties owe you, stock (the
//                month's count), assets entered, what is left of advances
//   Liabilities  what you owe parties
// A party that is both a customer and a vendor counts once, with its two sides netted, as on
// the dashboard: its bills to you less its payments, less what it supplied less what you paid.
//   Capital      investment − withdrawals
//   Profit on balance sheet basis = net assets (assets − liabilities) − capital
//
// Cash and stock come from the latest month entered on or before the month, so an older
// figure is never mistaken for none (the page says which month each is from).

export type PositionSale = { customer_id: string; kind: ContactKind; sale_date: string; amount: number };
export type PositionPayment = { customer_id: string; kind: ContactKind; payment_date: string; amount: number };

export type PositionInputs = {
  sales: PositionSale[]; // both sides, opening balances included
  payments: PositionPayment[]; // both sides: money, returns, adjustments and opening advances
  entries: ProfitEntry[]; // investment, withdrawal, asset and advance entries (others are ignored)
  counts: StockCount[];
  cash: CashBalance[];
};

export type FinancialPosition = {
  month: string; // YYYY-MM: the position at the end of it
  cash: CashBalance | null; // the latest entered on or before the month
  stock: StockCount | null; // the latest count on or before the month
  stockGoods: number; // raw material, semi-finished and finished goods
  stockPacking: number;
  stockRejected: number;
  receivables: number; // what parties owe you
  receivableParties: number;
  assets: { category: string; amount: number }[]; // machinery and the like, by what it is
  advances: { category: string; amount: number; monthsLeft: number; months: number }[]; // what is left of each advance
  totalAssets: number;
  payables: number; // what you owe parties
  payableParties: number;
  totalLiabilities: number;
  netAssets: number;
  invested: number;
  withdrawn: number;
  capital: number; // invested − withdrawn
  profit: number; // net assets − capital
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));
const latest = <T extends { month: string }>(list: T[], month: string): T | null =>
  list.filter((x) => x.month <= month).sort((a, b) => b.month.localeCompare(a.month))[0] ?? null;

export function buildPosition(month: string, input: PositionInputs): FinancialPosition {
  const end = nextMonthStart(month);

  // Each party's balance, both sides netted: + they owe you, − you owe them
  const balances = new Map<string, number>();
  const add = (kind: ContactKind, partyId: string, amount: number) =>
    balances.set(partyId, (balances.get(partyId) ?? 0) + (kind === 'customer' ? amount : -amount));
  for (const s of input.sales) if (s.sale_date < end) add(s.kind, s.customer_id, Number(s.amount));
  for (const p of input.payments) if (p.payment_date < end) add(p.kind, p.customer_id, -Number(p.amount));
  const owed = [...balances.values()].map(round2);

  const entries = input.entries.filter((e) => e.entry_date < end);
  const byCategory = new Map<string, { category: string; amount: number }>();
  for (const e of entries.filter((x) => x.kind === 'asset')) {
    const name = e.category?.trim() || 'Other assets';
    const row = byCategory.get(name.toLowerCase()) ?? { category: name, amount: 0 };
    row.amount = round2(row.amount + Number(e.amount));
    byCategory.set(name.toLowerCase(), row);
  }
  const advances = entries
    .filter((e) => e.kind === 'advance')
    .sort((a, b) => a.entry_date.localeCompare(b.entry_date))
    .map((e) => {
      const left = advanceLeftAfter(e, month);
      return { category: e.category?.trim() || 'Other', amount: left.amount, monthsLeft: left.months, months: Number(e.months) || 1 };
    })
    .filter((a) => a.amount > 0);

  const cash = latest(input.cash, month);
  const stock = latest(input.counts, month);
  const stockGoods = stock ? sum(['raw', 'wip', 'finished'].map((k) => categoryValue(stock.items, k as 'raw'))) : 0;
  const stockPacking = stock ? categoryValue(stock.items, 'packing') : 0;
  const stockRejected = stock ? categoryValue(stock.items, 'rejected') : 0;

  const receivables = sum(owed.filter((b) => b > 0));
  const assets = [...byCategory.values()].sort((a, b) => b.amount - a.amount);
  const totalAssets = sum([
    cash ? cash.cash + cash.bank : 0,
    receivables,
    stockGoods,
    stockPacking,
    stockRejected,
    ...assets.map((a) => a.amount),
    ...advances.map((a) => a.amount),
  ]);
  const payables = sum(owed.filter((b) => b < 0).map((b) => -b));
  const totalLiabilities = payables;
  const netAssets = round2(totalAssets - totalLiabilities);
  const invested = sum(entries.filter((e) => e.kind === 'investment').map((e) => Number(e.amount)));
  const withdrawn = sum(entries.filter((e) => e.kind === 'withdrawal').map((e) => Number(e.amount)));
  const capital = round2(invested - withdrawn);

  return {
    month,
    cash,
    stock,
    stockGoods,
    stockPacking,
    stockRejected,
    receivables,
    receivableParties: owed.filter((b) => b > 0).length,
    assets,
    advances,
    totalAssets,
    payables,
    payableParties: owed.filter((b) => b < 0).length,
    totalLiabilities,
    netAssets,
    invested,
    withdrawn,
    capital,
    profit: round2(netAssets - capital),
  };
}

// ---------------------------------------------------------------------------
// The report: the period it covers, and its lines (the page and the PDF show the same ones)
// ---------------------------------------------------------------------------

export type BalanceSheetPeriod = {
  yearly: boolean;
  year: number;
  month: string; // the month whose end the balance sheet is at
  startMonth: string; // the month before the period: the position the period started from
  firstMonth: string; // the period's first month
  name: string; // "December 2026" or "2026"
};

/** A monthly balance sheet is at the end of the month; a yearly one at the end of December, or of this month this year */
export function balanceSheetPeriod(p: { yearly: boolean; year: number; month: string; thisMonth: string; thisYear: number }): BalanceSheetPeriod {
  const month = p.yearly ? (p.year === p.thisYear ? p.thisMonth : `${p.year}-12`) : p.month < p.thisMonth ? p.month : p.thisMonth;
  const firstMonth = p.yearly ? `${p.year}-01` : month;
  const prev = (m: string) => {
    const [y, mm] = m.split('-').map(Number);
    return mm === 1 ? `${y - 1}-12` : `${y}-${String(mm - 1).padStart(2, '0')}`;
  };
  return { yearly: p.yearly, year: p.yearly ? p.year : Number(month.slice(0, 4)), month, startMonth: prev(firstMonth), firstMonth, name: p.yearly ? String(p.year) : month };
}

/** The net profit the Profit & loss page shows for the period */
export type PeriodProfit = { amount: number; months: number; estimated: number }; // estimated: months without both stock counts

export type BalanceSheet = {
  period: BalanceSheetPeriod;
  end: FinancialPosition;
  start: FinancialPosition;
  profit: PeriodProfit | null; // null before the profit migration
  needsUpdate: boolean; // the balance-sheet migration has not been run
};

export type SheetLine = {
  label: string;
  note?: string; // where a figure comes from, when it needs saying
  amount: number;
  style?: 'total' | 'grand' | 'highlight';
  bracket?: boolean; // shown as (amount): taken off
};

export type SheetSection = { title: string; lines: SheetLine[] };

const monthLabel = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
};

/** Where cash or stock comes from, when it is not the balance sheet's own month */
function fromNote(entered: { month: string } | null, month: string, none: string): string | undefined {
  if (!entered) return none;
  return entered.month === month ? undefined : `From ${monthLabel(entered.month)}`;
}

const parties = (n: number) => (n === 0 ? undefined : `${n} ${n === 1 ? 'party' : 'parties'}`);

export function balanceSheetSections({ period, end, start, profit }: BalanceSheet): SheetSection[] {
  const p = end;
  const assets: SheetLine[] = [
    { label: 'Cash in hand', note: fromNote(p.cash, p.month, 'Not entered'), amount: p.cash?.cash ?? 0 },
    { label: 'Bank balance', note: fromNote(p.cash, p.month, 'Not entered'), amount: p.cash?.bank ?? 0 },
    { label: 'Customer receivables (udhaar)', note: parties(p.receivableParties), amount: p.receivables },
  ];
  const stockNote = fromNote(p.stock, p.month, 'No stock count yet') ?? `Stock count of ${monthLabel(p.month)}`;
  assets.push({ label: 'Raw material, semi-finished and finished stock', note: stockNote, amount: p.stockGoods });
  if (p.stockPacking > 0 || p.stock) assets.push({ label: 'Packing material (drums, cans, bags)', note: stockNote, amount: p.stockPacking });
  if (p.stockRejected > 0) assets.push({ label: 'Waste / rejected stock', note: stockNote, amount: p.stockRejected });
  for (const a of p.assets) assets.push({ label: a.category, amount: a.amount });
  for (const a of p.advances) {
    assets.push({ label: `Advance ${a.category.toLowerCase()} paid`, note: `${a.monthsLeft} of ${a.months} ${a.months === 1 ? 'month' : 'months'} left`, amount: a.amount });
  }
  assets.push({ label: 'Total assets', amount: p.totalAssets, style: 'total' });

  const liabilities: SheetLine[] = [{ label: 'Vendor payables', note: parties(p.payableParties), amount: p.payables }];
  liabilities.push({ label: 'Total liabilities', amount: p.totalLiabilities, style: 'total' });
  liabilities.push({ label: 'Net assets (assets − liabilities)', amount: p.netAssets, style: 'grand' });

  const capital: SheetLine[] = [
    { label: 'Owner investment', amount: p.invested },
    { label: 'Less: owner withdrawals', amount: p.withdrawn, bracket: true },
    { label: 'Adjusted capital', amount: p.capital, style: 'total' },
    { label: 'Net assets', amount: p.netAssets, style: 'highlight' },
    { label: 'Profit on balance sheet basis (net assets − capital)', amount: p.profit, style: 'grand' },
  ];

  const during: SheetLine[] = [
    { label: `Profit on balance sheet basis at the end of ${monthLabel(start.month)}`, amount: start.profit },
    { label: `Profit on balance sheet basis at the end of ${monthLabel(p.month)}`, amount: p.profit },
    { label: `Change during ${period.yearly ? period.year : monthLabel(p.month)}`, amount: Math.round((p.profit - start.profit) * 100) / 100, style: 'total' },
  ];
  if (profit) {
    const note =
      profit.estimated === 0
        ? 'From the stock counts'
        : profit.estimated === profit.months
          ? 'Estimated from cost prices'
          : `${profit.estimated} of ${profit.months} months estimated from cost prices`;
    during.push({ label: 'Net profit on the Profit & loss page', note, amount: profit.amount, style: 'highlight' });
  }

  return [
    { title: 'Assets', lines: assets },
    { title: 'Liabilities', lines: liabilities },
    { title: 'Capital position', lines: capital },
    { title: `During ${period.yearly ? period.year : monthLabel(p.month)}`, lines: during },
  ];
}

/** Things to finish before the balance sheet is complete */
export function balanceSheetGaps({ end, needsUpdate }: BalanceSheet): ('update' | 'cash' | 'stock')[] {
  if (needsUpdate) return ['update'];
  return [...(end.cash?.month === end.month ? [] : ['cash' as const]), ...(end.stock?.month === end.month ? [] : ['stock' as const])];
}
