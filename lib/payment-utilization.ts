import type { PaymentMethod } from './types';
import { formatMonth, nextMonthStart } from './format';

// Payment utilization summary for one month: where the money received from customers went.
//
// The ledger does not record which receipt paid for which payment, so the money is matched
// by date, oldest first: every payment out in the month (to a vendor, a salary or other
// expense, or an owner withdrawal) uses the money received from customers on or before its
// date that is not used yet, the earliest receipt first. What is paid before enough has come
// in is shown as paid from money in hand before the month (or from investment).
//
// Only real money counts: cash, bank and cheques. Returns, settlements and opening balances
// are not money received or paid.

export type UtilizationParty = { id: string; name: string };
export type UtilizationSale = { customer_id: string; kind: 'customer' | 'vendor'; sale_date: string; amount: number; is_opening: boolean };
export type UtilizationPayment = {
  id: string;
  customer_id: string;
  kind: 'customer' | 'vendor';
  payment_date: string;
  amount: number;
  method: PaymentMethod;
  is_opening: boolean;
  created_at: string;
};
export type UtilizationEntry = { id: string; kind: 'expense' | 'withdrawal'; entry_date: string; amount: number; category: string | null; created_at: string };

export type UtilizationInputs = {
  month: string; // YYYY-MM
  thisMonth: string;
  parties: UtilizationParty[];
  sales: UtilizationSale[]; // bills (both sides) up to the end of the month
  payments: UtilizationPayment[]; // payments (both sides) up to the end of the month
  entries: UtilizationEntry[]; // expenses and withdrawals in the month
};

export type UseGroup = 'vendor' | 'salary' | 'expense' | 'withdrawal';
/** A column of the utilization table: one vendor, the other vendors, salary, other expenses or withdrawals */
export type UseColumn = { key: string; label: string; group: UseGroup; href: string };
export type UseRow = {
  id: string;
  date: string;
  partyId: string;
  party: string;
  received: number;
  used: Record<string, number>; // by column key
  totalUsed: number;
  balance: number;
};
/** Where the money went, in detail: each vendor, salary, each expense category, withdrawals */
export type UseLine = { label: string; group: UseGroup; amount: number; share: number; href: string };
export type ReceivableRow = {
  customerId: string;
  name: string;
  previous: number; // owed at the start of the month
  billed: number;
  received: number; // cash, bank and cheques
  credits: number; // returns and settlements
  outstanding: number; // owed at the end of the month (below 0: an advance)
};

export type PaymentUtilization = {
  month: string;
  isCurrent: boolean;
  columns: UseColumn[];
  rows: UseRow[];
  /** Paid before enough had come in this month: from money in hand before the month or investment */
  earlier: { used: Record<string, number>; total: number };
  totals: { received: number; used: Record<string, number>; totalUsed: number; balance: number };
  lines: UseLine[];
  earlierLines: UseLine[];
  receivables: ReceivableRow[];
  receivableTotals: Omit<ReceivableRow, 'customerId' | 'name'>;
  /** Customers who are also vendors you owe: the dashboard sets the two sides off, and so does `key.receivable` */
  setOff: { name: string; owedToThem: number }[];
  key: {
    received: number;
    utilized: number; // vendors, salary and other expenses, from this month's receipts
    withdrawn: number; // withdrawals from this month's receipts
    balance: number;
    fromEarlier: number;
    spent: number; // everything paid out in the month
    receivable: number; // what customers owe at the month end, after setting off what you owe the same parties (as on the dashboard)
  };
};

const MONEY: PaymentMethod[] = ['cash', 'bank', 'cheque'];
const SALARY = /salar|wage/i;
const MAX_VENDOR_COLUMNS = 3;

const round2 = (n: number) => Math.round(n * 100) / 100;
const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
const byDate = <T extends { date: string; created_at: string }>(a: T, b: T) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at);

export function buildPaymentUtilization(input: UtilizationInputs): PaymentUtilization {
  const { month } = input;
  const start = `${month}-01`;
  const end = nextMonthStart(month);
  const inMonth = (d: string) => d >= start && d < end;
  const name = new Map(input.parties.map((p) => [p.id, p.name]));
  const partyName = (id: string) => name.get(id) ?? 'Unknown';
  const period = `month=${month}`;

  // Money received from customers in the month, oldest first
  const receipts = input.payments
    .filter((p) => p.kind === 'customer' && !p.is_opening && MONEY.includes(p.method) && inMonth(p.payment_date) && p.amount > 0)
    .map((p) => ({ id: p.id, date: p.payment_date, created_at: p.created_at, partyId: p.customer_id, amount: round2(p.amount) }))
    .sort(byDate);

  // Money paid out in the month, oldest first
  type Out = { date: string; created_at: string; group: UseGroup; label: string; vendorId?: string; amount: number };
  const outs: Out[] = [
    ...input.payments
      .filter((p) => p.kind === 'vendor' && !p.is_opening && MONEY.includes(p.method) && inMonth(p.payment_date) && p.amount > 0)
      .map((p) => ({
        date: p.payment_date,
        created_at: p.created_at,
        group: 'vendor' as const,
        label: partyName(p.customer_id),
        vendorId: p.customer_id,
        amount: round2(p.amount),
      })),
    ...input.entries
      .filter((e) => inMonth(e.entry_date) && e.amount > 0)
      .map((e) => {
        const salary = e.kind === 'expense' && SALARY.test(e.category ?? '');
        const group: UseGroup = e.kind === 'withdrawal' ? 'withdrawal' : salary ? 'salary' : 'expense';
        return {
          date: e.entry_date,
          created_at: e.created_at,
          group,
          label: group === 'withdrawal' ? 'Withdrawal (personal)' : group === 'salary' ? 'Salary' : e.category || 'Other expenses',
          amount: round2(e.amount),
        };
      }),
  ].sort(byDate);

  // Columns: the largest vendors by name (the rest together), then salary, other expenses, withdrawals
  const vendorTotals = new Map<string, number>();
  for (const o of outs) if (o.vendorId) vendorTotals.set(o.vendorId, (vendorTotals.get(o.vendorId) ?? 0) + o.amount);
  const vendors = [...vendorTotals.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const named = vendors.length <= MAX_VENDOR_COLUMNS ? vendors : vendors.slice(0, MAX_VENDOR_COLUMNS - 1);
  const columnOf = (o: Out) =>
    o.vendorId ? (named.includes(o.vendorId) ? `v:${o.vendorId}` : 'v:other') : o.group === 'salary' ? 'salary' : o.group === 'expense' ? 'expense' : 'withdrawal';
  const columns: UseColumn[] = [
    ...named.map((id) => ({ key: `v:${id}`, label: partyName(id), group: 'vendor' as const, href: `/vendors/${id}` })),
    ...(vendors.length > named.length ? [{ key: 'v:other', label: 'Other vendors', group: 'vendor' as const, href: `/reports?side=vendor&${period}` }] : []),
    ...(outs.some((o) => o.group === 'salary') ? [{ key: 'salary', label: 'Salary', group: 'salary' as const, href: `/expenses?type=expense&${period}` }] : []),
    ...(outs.some((o) => o.group === 'expense') ? [{ key: 'expense', label: 'Other expenses', group: 'expense' as const, href: `/expenses?type=expense&${period}` }] : []),
    ...(outs.some((o) => o.group === 'withdrawal')
      ? [{ key: 'withdrawal', label: 'Withdrawal', group: 'withdrawal' as const, href: `/expenses?type=withdrawal&${period}` }]
      : []),
  ];

  // Match the money: each payment out uses the oldest receipt on or before its date with money left
  const left = receipts.map((r) => r.amount);
  const used = receipts.map(() => ({}) as Record<string, number>);
  const earlierUsed: Record<string, number> = {};
  const detail = new Map<string, { group: UseGroup; amount: number; vendorId?: string }>();
  const earlierDetail = new Map<string, { group: UseGroup; amount: number; vendorId?: string }>();
  const add = (map: Map<string, { group: UseGroup; amount: number; vendorId?: string }>, o: Out, amount: number) => {
    const key = o.vendorId ? `v:${o.vendorId}` : `${o.group}:${o.label}`;
    const line = map.get(key) ?? { group: o.group, amount: 0, vendorId: o.vendorId };
    line.amount = round2(line.amount + amount);
    map.set(key, line);
  };
  const labelOf = new Map<string, string>();
  for (const o of outs) {
    labelOf.set(o.vendorId ? `v:${o.vendorId}` : `${o.group}:${o.label}`, o.label);
    const col = columnOf(o);
    let rest = o.amount;
    for (let i = 0; i < receipts.length && rest > 0.004; i++) {
      if (receipts[i].date > o.date) break;
      const take = round2(Math.min(left[i], rest));
      if (take <= 0) continue;
      left[i] = round2(left[i] - take);
      rest = round2(rest - take);
      used[i][col] = round2((used[i][col] ?? 0) + take);
      add(detail, o, take);
    }
    if (rest > 0.004) {
      earlierUsed[col] = round2((earlierUsed[col] ?? 0) + rest);
      add(earlierDetail, o, rest);
    }
  }

  const rows: UseRow[] = receipts.map((r, i) => {
    const totalUsed = sum(Object.values(used[i]));
    return { id: r.id, date: r.date, partyId: r.partyId, party: partyName(r.partyId), received: r.amount, used: used[i], totalUsed, balance: round2(r.amount - totalUsed) };
  });
  const received = sum(rows.map((r) => r.received));
  const totalsUsed = Object.fromEntries(columns.map((c) => [c.key, sum(rows.map((r) => r.used[c.key] ?? 0))]));
  const totalUsed = sum(rows.map((r) => r.totalUsed));
  const earlierTotal = sum(Object.values(earlierUsed));

  const GROUP_ORDER: UseGroup[] = ['vendor', 'salary', 'expense', 'withdrawal'];
  const toLines = (map: Map<string, { group: UseGroup; amount: number; vendorId?: string }>): UseLine[] =>
    [...map.entries()]
      .map(([key, l]) => ({
        label: labelOf.get(key) ?? key,
        group: l.group,
        amount: l.amount,
        share: pct(l.amount, received),
        href: l.vendorId ? `/vendors/${l.vendorId}` : l.group === 'withdrawal' ? `/expenses?type=withdrawal&${period}` : `/expenses?type=expense&${period}`,
      }))
      .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || b.amount - a.amount);
  const lines = toLines(detail);
  const withdrawn = sum(lines.filter((l) => l.group === 'withdrawal').map((l) => l.amount));

  // What each customer owed at the start and the end of the month
  const owed = new Map<string, ReceivableRow>();
  const rowFor = (id: string) => {
    let r = owed.get(id);
    if (!r) owed.set(id, (r = { customerId: id, name: partyName(id), previous: 0, billed: 0, received: 0, credits: 0, outstanding: 0 }));
    return r;
  };
  for (const s of input.sales) {
    if (s.kind !== 'customer' || s.sale_date >= end) continue;
    const r = rowFor(s.customer_id);
    if (s.is_opening || s.sale_date < start) r.previous += s.amount;
    else r.billed += s.amount;
  }
  for (const p of input.payments) {
    if (p.kind !== 'customer' || p.payment_date >= end) continue;
    const r = rowFor(p.customer_id);
    if (p.is_opening || p.payment_date < start) r.previous -= p.amount;
    else if (MONEY.includes(p.method)) r.received += p.amount;
    else r.credits += p.amount;
  }
  const receivables = [...owed.values()]
    .map((r) => {
      const row = { ...r, previous: round2(r.previous), billed: round2(r.billed), received: round2(r.received), credits: round2(r.credits) };
      return { ...row, outstanding: round2(row.previous + row.billed - row.received - row.credits) };
    })
    .filter((r) => [r.previous, r.billed, r.received, r.credits, r.outstanding].some((v) => Math.abs(v) >= 0.5))
    .sort((a, b) => b.outstanding - a.outstanding || a.name.localeCompare(b.name));
  // What you owe each party as a vendor at the month end
  const vendorOwed = new Map<string, number>();
  for (const x of input.sales) if (x.kind === 'vendor' && x.sale_date < end) vendorOwed.set(x.customer_id, (vendorOwed.get(x.customer_id) ?? 0) + x.amount);
  for (const p of input.payments) if (p.kind === 'vendor' && p.payment_date < end) vendorOwed.set(p.customer_id, (vendorOwed.get(p.customer_id) ?? 0) - p.amount);
  const setOff = receivables
    .map((r) => ({ name: r.name, outstanding: r.outstanding, owedToThem: round2(vendorOwed.get(r.customerId) ?? 0) }))
    .filter((r) => r.outstanding > 0.5 && r.owedToThem > 0.5)
    .map(({ name, owedToThem }) => ({ name, owedToThem }));
  const netOwed = receivables.map((r) => round2(r.outstanding - Math.max(0, vendorOwed.get(r.customerId) ?? 0)));
  const receivableTotals = {
    previous: sum(receivables.map((r) => r.previous)),
    billed: sum(receivables.map((r) => r.billed)),
    received: sum(receivables.map((r) => r.received)),
    credits: sum(receivables.map((r) => r.credits)),
    outstanding: sum(receivables.map((r) => r.outstanding)),
  };

  return {
    month,
    isCurrent: month === input.thisMonth,
    columns,
    rows,
    earlier: { used: earlierUsed, total: earlierTotal },
    totals: { received, used: totalsUsed, totalUsed, balance: round2(received - totalUsed) },
    lines,
    earlierLines: toLines(earlierDetail),
    receivables,
    receivableTotals,
    setOff,
    key: {
      received,
      utilized: round2(totalUsed - withdrawn),
      withdrawn,
      balance: round2(received - totalUsed),
      fromEarlier: earlierTotal,
      spent: round2(totalUsed + earlierTotal),
      receivable: sum(netOwed.filter((v) => v > 0)),
    },
  };
}

/** Why the receivable key figure is below the customers' total: who it is set off against */
export const setOffNote = (u: PaymentUtilization) =>
  u.setOff.length
    ? `After setting off what you owe the same parties as vendors: ${u.setOff
        .map((x) => `${x.name} ${Math.round(x.owedToThem).toLocaleString('en-PK')}`)
        .join(', ')} (as on the dashboard).`
    : null;

/** "December 2026", or "December 2026 (so far)" for the running month */
export const utilizationPeriod = (u: PaymentUtilization) => `${formatMonth(u.month)}${u.isCurrent ? ' (so far)' : ''}`;
