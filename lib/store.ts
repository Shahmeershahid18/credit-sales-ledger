import {
  BusinessEntry,
  CustomerPrice,
  OwnerFigures,
  StockCount,
  Customer,
  CreditSale,
  Payment,
  Material,
  SaleBalance,
  CustomerSummary,
  CustomerStatus,
  CustomerLedger,
  LedgerRow,
  AgingRow,
  AgingSummary,
  DashboardStats,
  OverdueAgingBucket,
  MonthTotals,
  MonthlyBreakdownRow,
  MonthlyReport,
  MonthFlow,
  PartyLedger,
  PartyLedgerRow,
  PartySide,
  PartyStatement,
  QuantityHistory,
  QuantityMaterial,
} from './types';
import { createSampleData } from './sample-data';
import type { ContactKind } from './contacts';
import { addDays, daysBetween, formatDate, formatMonth, getTodayDateStr, quantityKey, unitGroup } from './format';

// ---------------------------------------------------------------------------
// Demo store (used only when Supabase is not configured).
// Kept on globalThis so it survives dev hot reloads; it is still lost when the
// server restarts.
// ---------------------------------------------------------------------------

type DemoData = {
  customers: Customer[];
  sales: CreditSale[];
  payments: Payment[];
  materials: Material[];
  businessEntries: BusinessEntry[];
  stockCounts: StockCount[];
  customerPrices: CustomerPrice[];
  ownerFigures: OwnerFigures[];
};

const globalStore = globalThis as typeof globalThis & { __ledgerDemoData?: DemoData };

export function getDemoData(): DemoData {
  // A store from before the financial position report (kept across a hot reload) is replaced
  if (!globalStore.__ledgerDemoData?.ownerFigures) {
    globalStore.__ledgerDemoData = createSampleData();
  }
  return globalStore.__ledgerDemoData;
}

// ---------------------------------------------------------------------------
// Pure calculations. These mirror the Supabase views so demo mode and live
// mode produce the same numbers.
// ---------------------------------------------------------------------------

function sum<T>(items: T[], pick: (item: T) => number): number {
  return items.reduce((total, item) => total + pick(item), 0);
}

function statusFor(outstanding: number, overdue: number): CustomerStatus {
  if (outstanding <= 0) return 'paid';
  return overdue > 0 ? 'overdue' : 'pending';
}

/**
 * Paid and outstanding amount of each sale. Matches the `sale_balances` view:
 * a payment linked to a sale settles that sale first; unlinked payments and any
 * overpayment on a linked sale go to the customer's oldest unpaid sales (FIFO).
 */
export function calculateSaleBalances(
  sales: CreditSale[],
  payments: Payment[],
  today: string = getTodayDateStr()
): SaleBalance[] {
  const saleById = new Map(sales.map((s) => [s.id, s]));
  const linkedBySale = new Map<string, number>();
  const poolByCustomer = new Map<string, number>();

  for (const p of payments) {
    const linkedSale = p.sale_id ? saleById.get(p.sale_id) : undefined;
    if (linkedSale && linkedSale.customer_id === p.customer_id) {
      linkedBySale.set(linkedSale.id, (linkedBySale.get(linkedSale.id) || 0) + Number(p.amount));
    } else {
      poolByCustomer.set(p.customer_id, (poolByCustomer.get(p.customer_id) || 0) + Number(p.amount));
    }
  }

  const salesByCustomer = new Map<string, CreditSale[]>();
  for (const s of sales) {
    const list = salesByCustomer.get(s.customer_id) || [];
    list.push(s);
    salesByCustomer.set(s.customer_id, list);
  }

  const result: SaleBalance[] = [];

  for (const [customerId, custSales] of salesByCustomer) {
    // Same order as the view: sale_date, created_at, id
    const ordered = [...custSales].sort(
      (a, b) =>
        a.sale_date.localeCompare(b.sale_date) ||
        (a.created_at || '').localeCompare(b.created_at || '') ||
        a.id.localeCompare(b.id)
    );

    // Pass 1: linked payments; overpayment on a sale joins the FIFO pool
    let pool = poolByCustomer.get(customerId) || 0;
    const linkedPaid = ordered.map((s) => {
      const linked = linkedBySale.get(s.id) || 0;
      const applied = Math.min(Number(s.amount), linked);
      pool += linked - applied;
      return applied;
    });

    // Pass 2: FIFO over what is still unpaid
    let priorRemaining = 0;
    ordered.forEach((s, i) => {
      const amount = Number(s.amount);
      const remaining = amount - linkedPaid[i];
      const fifoPaid = Math.min(remaining, Math.max(0, pool - priorRemaining));
      const paid = linkedPaid[i] + fifoPaid;

      result.push({
        ...s,
        paid_amount: paid,
        outstanding: amount - paid,
        days_overdue: Math.max(0, daysBetween(s.due_date, today)),
      });

      priorRemaining += remaining;
    });
  }

  return result;
}

/**
 * Per-customer totals. Matches the `customer_summary` view.
 */
export function calculateCustomerSummaries(
  customers: Customer[],
  saleBalances: SaleBalance[],
  payments: Payment[]
): CustomerSummary[] {
  return customers.map((c) => {
    const custSales = saleBalances.filter((s) => s.customer_id === c.id);
    const totalCreditSale = sum(custSales, (s) => Number(s.amount));
    const custPayments = payments.filter((p) => p.customer_id === c.id);
    const cleared = sum(custPayments, (p) => Number(p.amount));
    const returned = sum(
      custPayments.filter((p) => p.method === 'return'),
      (p) => Number(p.amount)
    );
    const paymentReceived = cleared - returned;
    const outstanding = sum(custSales, (s) => s.outstanding);
    const overdue = sum(
      custSales.filter((s) => s.days_overdue > 0),
      (s) => s.outstanding
    );
    const nextDueDate =
      custSales
        .filter((s) => s.outstanding > 0)
        .map((s) => s.due_date)
        .sort()[0] ?? null;

    return {
      customer_id: c.id,
      name: c.name,
      phone: c.phone,
      address: c.address,
      total_credit_sale: totalCreditSale,
      payment_received: paymentReceived,
      returned,
      outstanding,
      overdue,
      advance: Math.max(0, cleared - totalCreditSale),
      next_due_date: nextDueDate,
      status: statusFor(outstanding, overdue),
      is_customer: c.is_customer,
      is_vendor: c.is_vendor,
    };
  });
}

/**
 * Customer date-wise ledger with running balance
 */
export function calculateCustomerLedger(
  customerId: string,
  sales: CreditSale[],
  payments: Payment[],
  today: string = getTodayDateStr()
): CustomerLedger {
  const custSales = sales.filter((s) => s.customer_id === customerId);
  const custPayments = payments.filter((p) => p.customer_id === customerId);

  const saleBalances = calculateSaleBalances(custSales, custPayments, today);
  const balanceMap = new Map(saleBalances.map((sb) => [sb.id, sb]));

  type RawTx =
    | { kind: 'sale'; date: string; createdAt: string; data: CreditSale }
    | { kind: 'payment'; date: string; createdAt: string; data: Payment };

  const allTx: RawTx[] = [
    ...custSales.map((s) => ({ kind: 'sale' as const, date: s.sale_date, createdAt: s.created_at || '', data: s })),
    ...custPayments.map((p) => ({ kind: 'payment' as const, date: p.payment_date, createdAt: p.created_at || '', data: p })),
  ];

  // Ascending by date, sales before payments on the same date
  allTx.sort((a, b) => {
    const d = a.date.localeCompare(b.date);
    if (d !== 0) return d;
    if (a.kind !== b.kind) return a.kind === 'sale' ? -1 : 1;
    return a.createdAt.localeCompare(b.createdAt);
  });

  let runningBalance = 0;
  const rows: LedgerRow[] = [];

  for (const tx of allTx) {
    if (tx.kind === 'sale') {
      const s = tx.data;
      const amount = Number(s.amount);
      runningBalance += amount;

      const sb = balanceMap.get(s.id);
      let status: 'Paid' | 'Pending' | 'Overdue' = 'Pending';
      if (sb) {
        if (sb.outstanding === 0) status = 'Paid';
        else if (sb.days_overdue > 0) status = 'Overdue';
      }

      rows.push({
        id: s.id,
        date: s.sale_date,
        type: 'sale',
        material: s.material,
        quantity: s.quantity,
        unit: s.unit,
        rate: s.rate,
        debit: amount,
        credit: 0,
        balance: runningBalance,
        credit_days: s.credit_days,
        due_date: s.due_date,
        status,
        notes: s.notes,
      });
    } else {
      const p = tx.data;
      const amount = Number(p.amount);
      runningBalance -= amount;
      const linkedSale = p.sale_id ? balanceMap.get(p.sale_id) : undefined;

      rows.push({
        id: p.id,
        date: p.payment_date,
        type: 'payment',
        material: '—',
        debit: 0,
        credit: amount,
        balance: runningBalance,
        method: p.method,
        against: linkedSale ? `${linkedSale.material} · ${formatDate(linkedSale.sale_date)}` : undefined,
        status: '—',
        notes: p.notes,
      });
    }
  }

  const totalSale = sum(custSales, (s) => Number(s.amount));
  const totalReceived = sum(custPayments, (p) => Number(p.amount));
  const outstanding = sum(saleBalances, (s) => s.outstanding);
  const overdue = sum(
    saleBalances.filter((s) => s.days_overdue > 0),
    (s) => s.outstanding
  );
  const nextDueDate =
    saleBalances
      .filter((s) => s.outstanding > 0)
      .map((s) => s.due_date)
      .sort()[0] ?? null;

  return {
    rows,
    totalSale,
    totalReceived,
    outstanding,
    overdue,
    advance: Math.max(0, totalReceived - totalSale),
    nextDueDate,
    status: statusFor(outstanding, overdue),
  };
}

/**
 * Aging rows per customer + credit term. Matches the `overdue_aging` view.
 */
export function calculateAgingRows(saleBalances: SaleBalance[]): AgingRow[] {
  const rows = new Map<string, AgingRow>();

  for (const sb of saleBalances) {
    if (sb.outstanding <= 0) continue;

    const key = `${sb.customer_id}|${sb.credit_days}`;
    let row = rows.get(key);
    if (!row) {
      row = {
        customer_id: sb.customer_id,
        credit_days: sb.credit_days,
        total_outstanding: 0,
        total_overdue: 0,
        d1_30: 0,
        d31_60: 0,
        d61_90: 0,
        d90_plus: 0,
      };
      rows.set(key, row);
    }

    row.total_outstanding += sb.outstanding;
    if (sb.days_overdue > 0) {
      row.total_overdue += sb.outstanding;
      if (sb.days_overdue <= 30) row.d1_30 += sb.outstanding;
      else if (sb.days_overdue <= 60) row.d31_60 += sb.outstanding;
      else if (sb.days_overdue <= 90) row.d61_90 += sb.outstanding;
      else row.d90_plus += sb.outstanding;
    }
  }

  return [...rows.values()];
}

/**
 * Customer-wise overdue report from aging rows, optionally filtered by credit term
 */
export function groupAgingByCustomer(
  agingRows: AgingRow[],
  customerNames: Map<string, string>,
  creditDaysFilter?: number
): OverdueAgingBucket[] {
  const byCustomer = new Map<string, OverdueAgingBucket>();

  for (const r of agingRows) {
    if (creditDaysFilter && r.credit_days !== creditDaysFilter) continue;

    let b = byCustomer.get(r.customer_id);
    if (!b) {
      b = {
        customer_id: r.customer_id,
        customer_name: customerNames.get(r.customer_id) || 'Unknown Customer',
        total_outstanding: 0,
        total_overdue: 0,
        d1_30: 0,
        d31_60: 0,
        d61_90: 0,
        d90_plus: 0,
      };
      byCustomer.set(r.customer_id, b);
    }

    b.total_outstanding += r.total_outstanding;
    b.total_overdue += r.total_overdue;
    b.d1_30 += r.d1_30;
    b.d31_60 += r.d31_60;
    b.d61_90 += r.d61_90;
    b.d90_plus += r.d90_plus;
  }

  return [...byCustomer.values()].sort(
    (a, b) => b.total_overdue - a.total_overdue || b.total_outstanding - a.total_outstanding
  );
}

export function summarizeAging(agingRows: AgingRow[]): AgingSummary {
  return {
    notDue: sum(agingRows, (r) => r.total_outstanding - r.total_overdue),
    d1_30: sum(agingRows, (r) => r.d1_30),
    d31_60: sum(agingRows, (r) => r.d31_60),
    d61_90: sum(agingRows, (r) => r.d61_90),
    d90_plus: sum(agingRows, (r) => r.d90_plus),
  };
}

/**
 * Unpaid amount of entries falling due from today up to `days` days ahead
 */
export function calculateDueSoon(saleBalances: SaleBalance[], today: string = getTodayDateStr(), days = 7): number {
  const until = addDays(today, days);
  return sum(
    saleBalances.filter((s) => s.outstanding > 0 && s.due_date >= today && s.due_date <= until),
    (s) => s.outstanding
  );
}

/**
 * The five largest unpaid balances on one side. `nettedOf` gives, for a party that is
 * both a customer and a vendor, what it owes on this side after netting its other side
 * (0 when the balance is on the other side); such a party is then ranked by that amount.
 */
export function topBalances(
  summaries: CustomerSummary[],
  nettedOf?: (c: CustomerSummary) => number | undefined
): DashboardStats['topCustomers'] {
  return summaries
    .map((c) => {
      const netted = nettedOf?.(c);
      return {
        id: c.customer_id,
        name: c.name,
        outstanding: netted ?? c.outstanding,
        totalSale: c.total_credit_sale,
        status: c.status,
        netted: netted !== undefined,
      };
    })
    .filter((c) => c.outstanding > 0)
    .sort((a, b) => b.outstanding - a.outstanding)
    .slice(0, 5);
}

export function buildDashboardStats(
  summaries: CustomerSummary[],
  agingRows: AgingRow[],
  currentMonth: string,
  monthTotals: MonthTotals,
  dueThisWeek: number
): DashboardStats {
  const topCustomers = topBalances(summaries);

  return {
    totalCreditSale: sum(summaries, (c) => c.total_credit_sale),
    totalReceived: sum(summaries, (c) => c.payment_received),
    totalOutstanding: sum(summaries, (c) => c.outstanding),
    totalOverdue: sum(summaries, (c) => c.overdue),
    totalAdvance: sum(summaries, (c) => c.advance),
    customerCount: summaries.length,
    customersWithBalance: summaries.filter((c) => c.outstanding > 0).length,
    customersOverdue: summaries.filter((c) => c.overdue > 0).length,
    dueThisWeek,
    currentMonth: {
      name: formatMonth(currentMonth),
      sold: monthTotals.materialSold,
      received: monthTotals.paymentReceived,
      net: monthTotals.materialSold - monthTotals.paymentReceived,
    },
    agingSummary: summarizeAging(agingRows),
    topCustomers,
  };
}

// A period is a month (YYYY-MM) or a whole year (YYYY): both match by date prefix.
const inMonth = (dateStr: string, period: string) => dateStr.startsWith(`${period}-`);
const isYear = (period: string) => /^\d{4}$/.test(period);

/**
 * Totals for a month (YYYY-MM) or a year (YYYY). For a month this matches the
 * `monthly_report` SQL function.
 */
export function calculateMonthTotals(
  month: string,
  sales: CreditSale[],
  payments: Payment[],
  saleBalances: SaleBalance[]
): MonthTotals {
  return {
    materialSold: sum(newBusiness(sales).filter((s) => inMonth(s.sale_date, month)), (s) => Number(s.amount)),
    paymentReceived: sum(cashPayments(payments).filter((p) => inMonth(p.payment_date, month)), (p) => Number(p.amount)),
    paymentDue: sum(sales.filter((s) => inMonth(s.due_date, month)), (s) => Number(s.amount)),
    balanceRemaining: sum(saleBalances, (s) => s.outstanding),
  };
}

/**
 * Customer-wise activity for a month (YYYY-MM) or a year (YYYY). `sales` and
 * `payments` may contain other periods; only rows belonging to `month` are counted.
 */
export function buildMonthlyBreakdown(
  month: string,
  customers: Customer[],
  sales: CreditSale[],
  payments: Payment[]
): MonthlyBreakdownRow[] {
  return customers
    .map((c) => {
      const cSales = sales.filter((s) => s.customer_id === c.id);
      const sold = sum(newBusiness(cSales).filter((s) => inMonth(s.sale_date, month)), (s) => Number(s.amount));
      const due = sum(cSales.filter((s) => inMonth(s.due_date, month)), (s) => Number(s.amount));
      const received = sum(
        cashPayments(payments).filter((p) => p.customer_id === c.id && inMonth(p.payment_date, month)),
        (p) => Number(p.amount)
      );

      return {
        customerId: c.id,
        customerName: c.name,
        materialSold: sold,
        paymentReceived: received,
        paymentDue: due,
        monthBalance: sold - received,
      };
    })
    .filter((c) => c.materialSold > 0 || c.paymentReceived > 0 || c.paymentDue > 0)
    .sort((a, b) => a.customerName.localeCompare(b.customerName));
}

export function buildMonthlyReport(
  month: string,
  totals: MonthTotals,
  customerBreakdown: MonthlyBreakdownRow[]
): MonthlyReport {
  return {
    month,
    formattedMonth: isYear(month) ? month : formatMonth(month),
    ...totals,
    customerBreakdown,
  };
}

/** Payments that moved money: no settlement adjustments, no returns, and no opening balances (advances from before) */
export function cashPayments<T extends { method: string; is_opening?: boolean }>(payments: T[]): T[] {
  return payments.filter((p) => p.method !== 'adjustment' && p.method !== 'return' && !p.is_opening);
}

/** Sales or purchases made: opening balances are not new business */
export function newBusiness<T extends { is_opening?: boolean }>(sales: T[]): T[] {
  return sales.filter((s) => !s.is_opening);
}

/**
 * Sold, received, purchased and paid for each month in `months` (YYYY-MM), by each
 * entry's side. Adjustments are not money, so they are left out; entries outside
 * the months are ignored.
 */
export function buildMonthFlows(
  months: string[],
  sales: { kind: ContactKind; sale_date: string; amount: number; is_opening?: boolean }[],
  payments: { kind: ContactKind; payment_date: string; amount: number; method: string; is_opening?: boolean }[]
): MonthFlow[] {
  const byMonth = new Map<string, MonthFlow>(
    months.map((month) => [month, { month, sold: 0, received: 0, purchased: 0, paid: 0 }])
  );

  for (const s of newBusiness(sales)) {
    const flow = byMonth.get(s.sale_date.slice(0, 7));
    if (!flow) continue;
    if (s.kind === 'vendor') flow.purchased += Number(s.amount);
    else flow.sold += Number(s.amount);
  }
  for (const p of cashPayments(payments)) {
    const flow = byMonth.get(p.payment_date.slice(0, 7));
    if (!flow) continue;
    if (p.kind === 'vendor') flow.paid += Number(p.amount);
    else flow.received += Number(p.amount);
  }

  return months.map((m) => byMonth.get(m)!);
}

/**
 * Quantity sold (or bought) per material and month, in total and per party, for the
 * months given (YYYY-MM, oldest first). Opening balances are not material moved.
 */
export function buildQuantityHistory(
  months: string[],
  parties: { id: string; name: string }[],
  sales: { customer_id: string; material: string; unit: string | null; quantity: number; sale_date: string; is_opening?: boolean }[],
  returns: { customer_id: string; material: string; unit: string | null; quantity: number; date: string }[] = [] // taken off
): QuantityHistory {
  const monthIndex = new Map(months.map((m, i) => [m, i]));
  const names = new Map(parties.map((p) => [p.id, p.name]));
  const materials = new Map<string, QuantityMaterial & { byParty: Map<string, QuantityMaterial['parties'][number]> }>();

  // Sales add, returned goods (entered with product and quantity) take off
  const moves = [
    ...newBusiness(sales).map((s) => ({ ...s, sign: 1 })),
    ...returns.map((r) => ({ customer_id: r.customer_id, material: r.material, unit: r.unit, quantity: r.quantity, sale_date: r.date, sign: -1 })),
  ];
  for (const s of moves) {
    const i = monthIndex.get(s.sale_date.slice(0, 7));
    const qty = Number(s.quantity) * s.sign;
    if (i === undefined || !(Number(s.quantity) > 0)) continue;
    const key = quantityKey(s.material, s.unit);
    let m = materials.get(key);
    if (!m) {
      m = {
        key,
        name: s.material.trim(),
        unit: (s.unit ?? '').trim() || 'units',
        entries: 0,
        total: 0,
        byMonth: months.map(() => 0),
        parties: [],
        byParty: new Map(),
      };
      materials.set(key, m);
    }
    let p = m.byParty.get(s.customer_id);
    if (!p) {
      p = { id: s.customer_id, name: names.get(s.customer_id) ?? 'Unknown', total: 0, byMonth: months.map(() => 0) };
      m.byParty.set(s.customer_id, p);
    }
    if (s.sign > 0) m.entries += 1;
    m.total += qty;
    m.byMonth[i] += qty;
    p.total += qty;
    p.byMonth[i] += qty;
  }

  const byPartyTotal = (a: { total: number; name: string }, b: { total: number; name: string }) =>
    b.total - a.total || a.name.localeCompare(b.name);
  const list = [...materials.values()]
    .map(({ byParty, ...m }) => ({ ...m, parties: [...byParty.values()].sort(byPartyTotal) }))
    .sort((a, b) => b.entries - a.entries || a.name.localeCompare(b.name));

  return { months, materials: list, combined: combineMaterials(months, list) };
}

/**
 * All materials added up, one total per unit group: kg and tons together as tons, every
 * other unit (bag, truck…) with itself. Only groups of two or more materials.
 */
function combineMaterials(months: string[], materials: QuantityMaterial[]): QuantityMaterial[] {
  const groups = new Map<string, { unit: string; members: { m: QuantityMaterial; factor: number }[] }>();
  for (const m of materials) {
    const g = unitGroup(m.unit);
    const group = groups.get(g.key) ?? { unit: g.unit, members: [] };
    group.members.push({ m, factor: g.factor });
    groups.set(g.key, group);
  }

  return [...groups.entries()]
    .filter(([, g]) => g.members.length > 1)
    .map(([key, g]) => {
      const byParty = new Map<string, QuantityMaterial['parties'][number]>();
      const byMonth = months.map(() => 0);
      for (const { m, factor } of g.members) {
        m.byMonth.forEach((q, i) => (byMonth[i] += q * factor));
        for (const p of m.parties) {
          const party = byParty.get(p.id) ?? { id: p.id, name: p.name, total: 0, byMonth: months.map(() => 0) };
          party.total += p.total * factor;
          p.byMonth.forEach((q, i) => (party.byMonth[i] += q * factor));
          byParty.set(p.id, party);
        }
      }
      return {
        key: `all|${key}`,
        name: 'All materials',
        unit: g.unit,
        entries: g.members.reduce((s, x) => s + x.m.entries, 0),
        total: g.members.reduce((s, x) => s + x.m.total * x.factor, 0),
        byMonth,
        parties: [...byParty.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
        combines: g.members.map(({ m, factor }) =>
          factor !== 1 || m.unit.toLowerCase() !== g.unit.toLowerCase() ? `${m.name} (${m.unit} as ${g.unit})` : m.name
        ),
      };
    })
    .sort((a, b) => b.entries - a.entries);
}

// ---------------------------------------------------------------------------
// One party, one combined ledger
// ---------------------------------------------------------------------------

const ENTRY_ORDER: Record<PartyLedgerRow['type'], number> = { opening: -1, sale: 0, purchase: 1, return: 2, received: 3, paid: 4, adjustment: 5 };

function partySide(bills: CreditSale[], payments: Payment[], balances: SaleBalance[]): PartySide {
  const total = sum(bills, (b) => Number(b.amount));
  const allPaid = sum(payments, (p) => Number(p.amount));
  const adjusted = sum(
    payments.filter((p) => p.method === 'adjustment'),
    (p) => Number(p.amount)
  );
  const returned = sum(
    payments.filter((p) => p.method === 'return'),
    (p) => Number(p.amount)
  );
  const outstanding = sum(balances, (b) => b.outstanding);
  const overdue = sum(
    balances.filter((b) => b.days_overdue > 0),
    (b) => b.outstanding
  );
  return {
    total,
    paid: allPaid - adjusted - returned,
    adjusted,
    returned,
    outstanding,
    overdue,
    advance: Math.max(0, allPaid - total),
    nextDueDate:
      balances
        .filter((b) => b.outstanding > 0)
        .map((b) => b.due_date)
        .sort()[0] ?? null,
    status: statusFor(outstanding, overdue),
  };
}

/**
 * A party's sales, purchases and payments in one running ledger. Each side's bills
 * are still paid oldest first by that side's payments. A settlement's two halves
 * (received + paid) cancel out, so they show as one adjustment line.
 */
export function calculatePartyLedger(
  partyId: string,
  sales: CreditSale[],
  payments: Payment[],
  today: string = getTodayDateStr()
): PartyLedger {
  const bills = sales.filter((s) => s.customer_id === partyId);
  const pays = payments.filter((p) => p.customer_id === partyId);
  const side = (kind: ContactKind) => {
    const b = bills.filter((x) => x.kind === kind);
    const p = pays.filter((x) => x.kind === kind);
    const balances = calculateSaleBalances(b, p, today);
    return { summary: partySide(b, p, balances), balances };
  };
  const customer = side('customer');
  const vendor = side('vendor');
  const balanceById = new Map([...customer.balances, ...vendor.balances].map((b) => [b.id, b]));

  type Line = Omit<PartyLedgerRow, 'balance'> & { createdAt: string };
  const lines: Line[] = bills.map((b) => {
    const bal = balanceById.get(b.id);
    const amount = Number(b.amount);
    const isPurchase = b.kind === 'vendor';
    return {
      id: b.id,
      date: b.sale_date,
      type: b.is_opening ? 'opening' : isPurchase ? 'purchase' : 'sale',
      material: b.material,
      quantity: b.quantity,
      unit: b.unit,
      rate: b.rate,
      amount,
      debit: isPurchase ? 0 : amount,
      credit: isPurchase ? amount : 0,
      credit_days: b.credit_days,
      due_date: b.due_date,
      status: !bal ? 'Pending' : bal.outstanding <= 0 ? 'Paid' : bal.days_overdue > 0 ? 'Overdue' : 'Pending',
      linked: pays.filter((p) => p.sale_id === b.id).length,
      notes: b.notes,
      createdAt: b.created_at || '',
    };
  });

  const settlementsSeen = new Set<string>();
  for (const p of pays) {
    const amount = Number(p.amount);
    if (p.method === 'adjustment') {
      const key = p.settlement_id || p.id;
      if (settlementsSeen.has(key)) continue;
      settlementsSeen.add(key);
      lines.push({
        id: key,
        date: p.payment_date,
        type: 'adjustment',
        amount,
        debit: 0,
        credit: 0,
        method: p.method,
        notes: p.notes,
        createdAt: p.created_at || '',
      });
      continue;
    }
    const isPaid = p.kind === 'vendor';
    const linked = p.sale_id ? balanceById.get(p.sale_id) : undefined;
    lines.push({
      id: p.id,
      date: p.payment_date,
      // A return lowers the balance on the same side a payment does
      type: p.is_opening ? 'opening' : p.method === 'return' ? 'return' : isPaid ? 'paid' : 'received',
      amount,
      debit: isPaid ? amount : 0,
      credit: isPaid ? 0 : amount,
      // Returns: what came back (product, quantity × rate)
      ...(p.method === 'return' && p.return_material
        ? {
            material: p.return_material,
            quantity: p.return_quantity ?? undefined,
            unit: p.return_unit ?? undefined,
            rate: p.return_rate ?? undefined,
          }
        : {}),
      method: p.method,
      against: linked ? `${linked.material} · ${formatDate(linked.sale_date)}` : undefined,
      notes: p.notes,
      createdAt: p.created_at || '',
    });
  }

  lines.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      ENTRY_ORDER[a.type] - ENTRY_ORDER[b.type] ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id)
  );

  let balance = 0;
  const rows: PartyLedgerRow[] = lines.map((line) => {
    const { createdAt, ...row } = line;
    void createdAt;
    balance += row.debit - row.credit;
    return { ...row, balance };
  });

  return {
    rows,
    customer: customer.summary,
    vendor: vendor.summary,
    net: balance,
    settleable: Math.min(customer.summary.outstanding, vendor.summary.outstanding),
  };
}

/**
 * The ledger lines from `from` to `to` (inclusive), with the balance brought forward
 */
export function buildPartyStatement(ledger: PartyLedger, from: string, to: string): PartyStatement {
  const before = ledger.rows.filter((r) => r.date < from);
  const rows = ledger.rows.filter((r) => r.date >= from && r.date <= to);
  const opening = before.length ? before[before.length - 1].balance : 0;
  const totalDebit = sum(rows, (r) => r.debit);
  const totalCredit = sum(rows, (r) => r.credit);
  return { from, to, opening, closing: opening + totalDebit - totalCredit, totalDebit, totalCredit, rows };
}
