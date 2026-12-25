import type { BusinessEntryKind, OwnerFigures, PaymentMethod, ProfitMonth, StockCount } from './types';
import type { ContactKind } from './contacts';
import { addDays, formatDate, formatMonth, formatMonthShort, formatRs, nextMonthStart, shiftMonth } from './format';
import { categoryValue } from './stock';

// The one-page Business Financial Position report, worked out the same way in demo mode and
// live mode. The page and the PDF show the same lines.
//
// 1. Business performance, for the period: the reporting month alone, the year to date (from
//    January, or from the ledger's first month when that is later), or since the ledger's first month. Cost of goods sold
//    is opening stock + purchases − closing stock when the month before the period and the
//    reporting month are both counted; else each month's own figure (by stock count, or at
//    cost prices as an estimate), as on the Profit page.
// 2. Assets and liabilities at the end of the reporting month. Cash and bank and machinery
//    are typed in by the owner; a month without its own figures uses the latest before it.
//    Stock, and empty drums and cans (packing material), come from the latest stock count.
//    A party that is both customer and vendor counts once, its two sides netted, as on the
//    dashboard.
// 3. Capital position: investment − withdrawals. Net assets − capital is the profit or loss
//    on balance sheet basis, to date. It is set against the profit per records over the same
//    span (from the ledger's first month), and the gap is the unreconciled difference.

export type PositionSale = { customer_id: string; kind: ContactKind; sale_date: string; amount: number };
export type PositionPayment = {
  customer_id: string;
  kind: ContactKind;
  payment_date: string;
  amount: number;
  method: PaymentMethod;
  is_opening: boolean;
};
export type PositionEntry = { kind: BusinessEntryKind; entry_date: string; amount: number };

export type ReportRange = 'ytd' | 'month' | 'all';

export type FinancialInputs = {
  month: string; // YYYY-MM: the reporting month
  range: ReportRange;
  firstMonth: string; // the ledger's first month with any business
  thisMonth: string;
  today: string; // YYYY-MM-DD
  profitMonths: ProfitMonth[]; // every month from min(firstMonth, period start) to `month`, oldest first
  sales: PositionSale[]; // both sides, opening balances included, up to the end of `month`
  payments: PositionPayment[]; // both sides: money, returns, adjustments and opening advances
  entries: PositionEntry[]; // investments and withdrawals (others are ignored)
  counts: StockCount[];
  figures: OwnerFigures[];
};

export type Performance = {
  from: string;
  to: string;
  months: number;
  sales: number;
  customerReturns: number;
  netSales: number;
  averageSales: number;
  collected: number; // from customers, in cash, bank and cheques
  paidToSuppliers: number;
  purchases: number; // after vendor returns
  vendorReturns: number;
  cogs: number;
  cogsBasis: 'period' | 'months';
  openingStock: number | null; // with cogsBasis 'period'
  closingStock: number | null;
  estimatedMonths: number; // months whose cost is an estimate (cogsBasis 'months')
  uncosted: number; // sales without any cost, in estimated months
  grossProfit: number;
  expenses: number;
  netProfit: number;
};

export type Position = {
  month: string;
  figures: OwnerFigures | null; // the latest entered on or before the month
  stock: StockCount | null; // the latest count on or before the month
  cashBank: number;
  receivables: number;
  receivableParties: number;
  stockGoods: number; // raw material, semi-finished and finished
  stockPacking: number; // empty drums, cans and other packing material
  stockWaste: number;
  machinery: number;
  prepaid: number; // paid in advance, not used up yet (advance rent and the like)
  totalAssets: number;
  payables: number;
  payableParties: number;
  netAssets: number;
  invested: number;
  withdrawn: number;
  capital: number;
  profit: number; // on balance sheet basis: net assets − capital
};

export type FinancialReport = {
  month: string;
  range: ReportRange;
  isCurrent: boolean; // the month is still running
  reportingDate: string; // YYYY-MM-DD
  firstMonth: string;
  performance: Performance;
  position: Position;
  records: { from: string; netProfit: number }; // profit per records from the ledger's first month
  difference: number; // balance sheet basis − records basis
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));
const latest = <T extends { month: string }>(list: T[], month: string): T | null =>
  list.filter((x) => x.month <= month).sort((a, b) => b.month.localeCompare(a.month))[0] ?? null;
const MONEY: PaymentMethod[] = ['cash', 'bank', 'cheque'];

/** The first month of the report's period: the month itself, January (or the ledger's first month, if later), or the ledger's first month */
export function periodStart(month: string, range: ReportRange, firstMonth: string): string {
  if (range === 'month') return month;
  if (range === 'all') return firstMonth < month ? firstMonth : month;
  const january = `${month.slice(0, 4)}-01`;
  return firstMonth > january && firstMonth <= month ? firstMonth : january;
}

/** "Nov 2026", "Jan-Nov 2026" or "Dec 2025 - Nov 2026" */
export function periodLabel(from: string, to: string): string {
  if (from === to) return `${formatMonthShort(to)} ${to.slice(0, 4)}`;
  if (from.slice(0, 4) === to.slice(0, 4)) return `${formatMonthShort(from)}-${formatMonthShort(to)} ${to.slice(0, 4)}`;
  return `${formatMonthShort(from)} ${from.slice(0, 4)} - ${formatMonthShort(to)} ${to.slice(0, 4)}`;
}

export function buildPerformance(input: FinancialInputs, from: string): Performance {
  const { month } = input;
  const months = input.profitMonths.filter((m) => m.month >= from && m.month <= month);
  const total = (pick: (m: ProfitMonth) => number) => sum(months.map(pick));
  const start = `${from}-01`;
  const end = nextMonthStart(month);
  const paid = (kind: ContactKind) =>
    sum(
      input.payments
        .filter((p) => p.kind === kind && !p.is_opening && MONEY.includes(p.method) && p.payment_date >= start && p.payment_date < end)
        .map((p) => p.amount)
    );

  const sales = total((m) => m.sales);
  const customerReturns = total((m) => m.customerReturns);
  const netSales = round2(sales - customerReturns);
  const purchases = total((m) => m.netPurchases);
  const opening = input.counts.find((c) => c.month === shiftMonth(from, -1)) ?? null;
  const closing = input.counts.find((c) => c.month === month) ?? null;
  const byPeriod = Boolean(opening && closing);
  const cogs = byPeriod ? round2(opening!.total + purchases - closing!.total) : total((m) => m.costOfSales);
  const estimated = byPeriod ? [] : months.filter((m) => m.method === 'estimate');
  const grossProfit = round2(netSales - cogs);
  const expenses = total((m) => m.expenses);

  return {
    from,
    to: month,
    months: months.length,
    sales,
    customerReturns,
    netSales,
    averageSales: months.length ? round2(netSales / months.length) : 0,
    collected: paid('customer'),
    paidToSuppliers: paid('vendor'),
    purchases,
    vendorReturns: total((m) => m.vendorReturns),
    cogs,
    cogsBasis: byPeriod ? 'period' : 'months',
    openingStock: byPeriod ? opening!.total : null,
    closingStock: byPeriod ? closing!.total : null,
    estimatedMonths: estimated.length,
    uncosted: sum(estimated.flatMap((m) => m.uncosted.map((u) => u.amount))),
    grossProfit,
    expenses,
    netProfit: round2(grossProfit - expenses),
  };
}

export function buildPosition(input: FinancialInputs): Position {
  const { month } = input;
  const end = nextMonthStart(month);

  // Each party's balance, both sides netted: + they owe you, − you owe them
  const balances = new Map<string, number>();
  const add = (kind: ContactKind, partyId: string, amount: number) =>
    balances.set(partyId, (balances.get(partyId) ?? 0) + (kind === 'customer' ? amount : -amount));
  for (const s of input.sales) if (s.sale_date < end) add(s.kind, s.customer_id, Number(s.amount));
  for (const p of input.payments) if (p.payment_date < end) add(p.kind, p.customer_id, -Number(p.amount));
  const owed = [...balances.values()].map(round2);

  const figures = latest(input.figures, month);
  const stock = latest(input.counts, month);
  const value = (kind: 'raw' | 'wip' | 'finished' | 'packing' | 'rejected') => (stock ? categoryValue(stock.items, kind) : 0);
  // A count saved without categories (older counts) is all goods
  const stockPacking = value('packing');
  const stockWaste = value('rejected');
  const stockGoods = stock ? round2(stock.total - stockPacking - stockWaste) : 0;

  const cashBank = figures?.cash_bank ?? 0;
  const machinery = figures?.machinery ?? 0;
  const prepaid = figures?.prepaid ?? 0;
  const receivables = sum(owed.filter((b) => b > 0));
  const payables = sum(owed.filter((b) => b < 0).map((b) => -b));
  const totalAssets = sum([cashBank, receivables, stockGoods, stockPacking, stockWaste, machinery, prepaid]);
  const netAssets = round2(totalAssets - payables);
  const entries = input.entries.filter((e) => e.entry_date < end);
  const invested = sum(entries.filter((e) => e.kind === 'investment').map((e) => e.amount));
  const withdrawn = sum(entries.filter((e) => e.kind === 'withdrawal').map((e) => e.amount));
  const capital = round2(invested - withdrawn);

  return {
    month,
    figures,
    stock,
    cashBank,
    receivables,
    receivableParties: owed.filter((b) => b > 0).length,
    stockGoods,
    stockPacking,
    stockWaste,
    machinery,
    prepaid,
    totalAssets,
    payables,
    payableParties: owed.filter((b) => b < 0).length,
    netAssets,
    invested,
    withdrawn,
    capital,
    profit: round2(netAssets - capital),
  };
}

export function buildFinancialReport(input: FinancialInputs): FinancialReport {
  const { month } = input;
  const from = periodStart(month, input.range, input.firstMonth);
  const performance = buildPerformance(input, from);
  const position = buildPosition(input);

  // Profit per records to date: the period's, plus each earlier month's from the ledger's first
  const recordsFrom = input.firstMonth < from ? input.firstMonth : from;
  const before = sum(input.profitMonths.filter((m) => m.month >= recordsFrom && m.month < from).map((m) => m.netProfit));
  const records = { from: recordsFrom, netProfit: round2(performance.netProfit + before) };
  const isCurrent = month === input.thisMonth;

  return {
    month,
    range: input.range,
    isCurrent,
    reportingDate: isCurrent ? input.today : addDays(nextMonthStart(month), -1),
    firstMonth: input.firstMonth,
    performance,
    position,
    records,
    difference: round2(position.profit - records.netProfit),
  };
}

// ---------------------------------------------------------------------------
// The report's lines, observations and next steps (the page and the PDF show the same)
// ---------------------------------------------------------------------------

/** 'total': a subtotal; 'loss' / 'gain': a result, red or green */
/** `href`: the page where the figure comes from, to check or change it (the web page only, not the PDF) */
export type ReportLine = { label: string; amount: number; note?: string; style?: 'total' | 'loss' | 'gain'; warn?: boolean; href?: string };
export type ReportTable = { title: string; lines: ReportLine[] };
/** Text in parts; `bold` parts are emphasised */
export type ReportPoint = { text: string; bold?: boolean }[];

const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
const months = (n: number) => `${n} ${n === 1 ? 'month' : 'months'}`;
const result = (v: number): ReportLine['style'] => (v < 0 ? 'loss' : 'gain');
const profitWord = (v: number) => (v < 0 ? 'loss' : 'profit');

/** An amount in words the owner uses: "Rs. 2.81 crore", "Rs. 97 lakh", "Rs. 4.31 lakh", "Rs. 85,000" */
export function inLakh(value: number): string {
  const v = Math.abs(value);
  const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));
  if (v >= 1e7) return `Rs. ${trim(v / 1e7, 2)} crore`;
  if (v >= 1e5) return `Rs. ${trim(v / 1e5, v >= 1e6 ? 1 : 2)} lakh`;
  return formatRs(v);
}

export function reportTitle(report: FinancialReport): { period: string; date: string } {
  return { period: periodLabel(report.performance.from, report.month), date: formatDate(report.reportingDate) };
}

export function reportTables(report: FinancialReport): ReportTable[] {
  const { performance: p, position: b, month } = report;
  const monthName = formatMonth(month);
  const from = (x: { month: string } | null) => (x && x.month !== month ? `From ${formatMonth(x.month)}` : undefined);
  // The list pages show a month or a year: the month alone, else the reporting month's year
  const period = report.range === 'month' ? `month=${month}` : `year=${month.slice(0, 4)}`;
  const stockPage = `/stock/${b.stock?.month ?? month}`;

  const cogsLabel =
    p.cogsBasis === 'period'
      ? `Cost of goods sold (opening stock ${formatRs(p.openingStock)} + purchases - closing stock ${formatRs(p.closingStock)})`
      : p.estimatedMonths === 0
      ? 'Cost of goods sold (by stock counts)'
      : p.estimatedMonths === p.months
      ? 'Cost of goods sold (estimate, at cost prices)'
      : `Cost of goods sold (${months(p.months - p.estimatedMonths)} by stock count, ${p.estimatedMonths} estimated at cost prices)`;

  const performance: ReportLine[] = [
    { label: 'Total sales (cash + udhaar)', amount: p.sales, href: `/reports?${period}` },
    ...(p.customerReturns
      ? [
          { label: 'Less: customer returns', amount: -p.customerReturns, href: `/returns?${period}` },
          { label: 'Net sales', amount: p.netSales, style: 'total' as const },
        ]
      : []),
    { label: 'Average monthly sales', amount: p.averageSales, note: `Over ${months(p.months)}` },
    { label: 'Collected from customers', amount: p.collected, note: 'Cash, bank and cheques', href: `/reports?${period}` },
    { label: `Purchases (recorded bills${p.vendorReturns ? ', after returns' : ''})`, amount: p.purchases, href: `/reports?side=vendor&${period}` },
    { label: 'Paid to suppliers', amount: p.paidToSuppliers, href: `/reports?side=vendor&${period}` },
    {
      label: cogsLabel,
      amount: p.cogs,
      note: p.uncosted ? `${formatRs(p.uncosted)} of sales without a cost price` : undefined,
      warn: p.uncosted > 0,
      href: p.uncosted > 0 ? '/profit/cost-prices' : `/profit?month=${month}`,
    },
    { label: `Gross profit (${pct(p.grossProfit, p.netSales)}% margin)`, amount: p.grossProfit, style: 'total', href: `/profit?month=${month}` },
    {
      label: `Operating expenses (${months(p.months)}${p.months > 1 ? `; ${formatRs(p.expenses / p.months)} per month` : ''})`,
      amount: p.expenses,
      href: `/expenses?type=expense&${period}`,
    },
    { label: `NET ${p.netProfit < 0 ? 'LOSS' : 'PROFIT'} per records`, amount: p.netProfit, style: result(p.netProfit) },
  ];

  const stockNote = b.stock ? `Count of ${formatMonth(b.stock.month)}` : 'No stock count yet';
  const assets: ReportLine[] = [
    {
      label: 'Cash and bank (reported)',
      amount: b.cashBank,
      note: b.figures ? from(b.figures) : 'Not entered',
      warn: !b.figures || b.figures.month !== month,
      href: '#figures',
    },
    {
      label: 'Customer receivables (udhaar)',
      amount: b.receivables,
      note: `${b.receivableParties} ${b.receivableParties === 1 ? 'party' : 'parties'}`,
      href: '/customers',
    },
    { label: 'Raw material + finished stock (last count)', amount: b.stockGoods, note: stockNote, warn: !b.stock || b.stock.month !== month, href: stockPage },
    {
      label: 'Empty drums and cans (packing material)',
      amount: b.stockPacking,
      note: b.stock && b.stockPacking === 0 ? 'None in the stock count' : undefined,
      href: stockPage,
    },
    ...(b.stockWaste ? [{ label: 'Waste / rejected stock', amount: b.stockWaste, href: stockPage }] : []),
    {
      label: 'Machinery and manufacturing containers',
      amount: b.machinery,
      note: b.figures ? from(b.figures) : 'Not entered',
      warn: !b.figures,
      href: '#figures',
    },
    {
      label: 'Prepaid expenses (advance rent)',
      amount: b.prepaid,
      note: [b.figures ? from(b.figures) : 'Not entered', 'paid ahead, not used up yet'].filter(Boolean).join('; '),
      href: '#figures',
    },
    { label: 'TOTAL ASSETS', amount: b.totalAssets, style: 'total' },
    {
      label: 'Less: vendor payables',
      amount: b.payables,
      note: `${b.payableParties} ${b.payableParties === 1 ? 'party' : 'parties'}`,
      href: '/vendors',
    },
    { label: 'NET ASSETS', amount: b.netAssets, style: 'total' },
  ];

  const sameSpan = report.records.from === p.from;
  const capital: ReportLine[] = [
    { label: 'Owner investment', amount: b.invested, note: 'To date', href: `/expenses?type=investment&year=${month.slice(0, 4)}` },
    { label: 'Less: owner withdrawals', amount: -b.withdrawn, note: 'To date', href: `/expenses?type=withdrawal&year=${month.slice(0, 4)}` },
    { label: 'Adjusted capital', amount: b.capital, style: 'total' },
    { label: 'Net assets', amount: b.netAssets },
    { label: `Net ${profitWord(b.profit)} on balance sheet basis`, amount: b.profit, note: 'Net assets - adjusted capital, to date' },
    {
      label: `Net ${profitWord(report.records.netProfit)} per records (${sameSpan ? 'section 1' : periodLabel(report.records.from, month)})`,
      amount: report.records.netProfit,
    },
    { label: 'Unreconciled difference', amount: report.difference, style: Math.abs(report.difference) >= 1 ? 'loss' : 'total' },
  ];

  return [
    { title: `1. Business Performance (${periodLabel(p.from, month)})`, lines: performance },
    { title: `2. Assets and Liabilities (${report.isCurrent ? `${monthName} so far` : `end of ${monthName}`})`, lines: assets },
    { title: '3. Capital Position', lines: capital },
  ];
}

export function reportObservations(report: FinancialReport): ReportPoint[] {
  const { performance: p, position: b } = report;
  const points: ReportPoint[] = [];
  const span = months(p.months);

  const cash = !b.figures
    ? ' Cash and bank has not been entered.'
    : b.cashBank === 0
    ? ' Cash and bank is reported as nil.'
    : ` Cash and bank is ${inLakh(b.cashBank)}${b.cashBank < 0 ? ' overdrawn' : ''}.`;
  points.push([
    { text: `The business made a ` },
    { text: `${profitWord(p.netProfit)} of ${inLakh(p.netProfit)}`, bold: true },
    { text: ` per records in ${span}, on sales of ${inLakh(p.netSales)}. On the balance sheet it shows a ${profitWord(b.profit)} of ${inLakh(b.profit)} to date.${cash}` },
  ]);

  if (p.netSales > 0) {
    const covers = p.grossProfit >= p.expenses;
    points.push([
      { text: 'Gross margin is ' },
      { text: `${pct(p.grossProfit, p.netSales)}%`, bold: true },
      {
        text: `. Operating expenses take ${pct(p.expenses, p.netSales)}% of sales, so gross profit ${
          covers ? `covers them with ${inLakh(p.grossProfit - p.expenses)} left` : 'does not cover them'
        }.`,
      },
    ]);
  }

  if (b.receivables > 0) {
    const share = pct(b.receivables, b.totalAssets);
    const ofSales = p.averageSales > 0 ? `about ${Math.round((b.receivables / p.averageSales) * 10) / 10} months of sales, ` : '';
    points.push([
      { text: `${inLakh(b.receivables)} (${ofSales}${share}% of assets) is owed by customers.${share >= 40 ? ' Faster recovery is the biggest lever.' : ''}` },
    ]);
  }

  if (b.payables > 0) {
    points.push([{ text: `${inLakh(b.payables)} is owed to suppliers, against ${inLakh(b.stockGoods + b.stockPacking)} of stock held.` }]);
  }

  if (Math.abs(report.difference) >= 1) {
    const reasons: string[] = [];
    if (p.estimatedMonths) reasons.push(`${p.estimatedMonths} of ${span} use estimated costs because stock was not counted`);
    if (!b.figures || b.figures.month !== report.month) reasons.push('cash and bank are not entered for the month');
    points.push([
      { text: `${inLakh(report.difference)} between records and the balance sheet is unreconciled. ` },
      {
        text: `${reasons.length ? `${reasons.join('; ')}. ` : ''}Missing purchases or expenses, a fresh stock count, and opening balances from before the ledger started can explain it.`,
      },
    ]);
  }

  points.push([{ text: 'Not yet included: depreciation on machinery, unpaid bills, bad debts and discounts, which can lower the profit.' }]);
  return points;
}

export function reportNextSteps(report: FinancialReport): ReportPoint[] {
  const { performance: p, position: b, month } = report;
  const steps: ReportPoint[] = [];
  const date = formatDate(report.reportingDate);

  if (Math.abs(report.difference) >= 1) {
    steps.push([
      { text: 'Get the ' },
      { text: 'supplier account statement', bold: true },
      { text: ' (total purchases, payments, balance) and the ' },
      { text: 'cash book / bank statement', bold: true },
      { text: ', and check every purchase, payment and expense is entered.' },
    ]);
  }
  if (!b.stock || b.stock.month !== month || (b.stock && b.stockPacking === 0)) {
    steps.push([
      { text: 'Count stock', bold: true },
      { text: ` as at ${date}, with empty drums and cans as packing material.` },
    ]);
  }
  if (!b.figures || b.figures.month !== month) {
    steps.push([{ text: 'Enter ' }, { text: 'cash and bank', bold: true }, { text: `, machinery and prepaid (advance rent) for ${formatMonth(month)} on the Financial position page.` }]);
  }
  if (p.uncosted > 0) steps.push([{ text: 'Set ' }, { text: 'cost prices', bold: true }, { text: ' for the products sold without one.' }]);
  if (b.receivables > 0) steps.push([{ text: 'List customers who owe money, with the age of each due (Overdue page), and follow up the oldest first.' }]);
  steps.push([{ text: 'Produce this report every month, on the same date, to compare the months.' }]);
  return steps;
}
