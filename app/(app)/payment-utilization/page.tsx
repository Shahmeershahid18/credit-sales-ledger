import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { AlertTriangle, Info } from 'lucide-react';
import { getPaymentUtilization } from '@/lib/queries';
import { formatMonth, getCurrentMonthStr, isValidMonthStr } from '@/lib/format';
import { utilizationPeriod, type PaymentUtilization } from '@/lib/payment-utilization';
import { MonthPicker } from '@/components/MonthPicker';
import { PdfActions } from '@/components/PdfActions';
import { PageHeader, cardClass } from '@/components/ui';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Payment utilization' };

interface PaymentUtilizationPageProps {
  searchParams: Promise<{ month?: string }>; // ?month=YYYY-MM
}

/** Where the money received from customers in a month went, and what customers still owe */
export default async function PaymentUtilizationPage({ searchParams }: PaymentUtilizationPageProps) {
  const raw = await searchParams;
  const thisMonth = getCurrentMonthStr();
  const month = isValidMonthStr(raw.month) && raw.month <= thisMonth ? raw.month : thisMonth;
  const { data: u, noExpenses } = await getPaymentUtilization(month);
  const monthName = formatMonth(month);
  const empty = u.rows.length === 0 && u.earlier.total === 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment utilization"
        appBackHref="/more"
        appDescription={utilizationPeriod(u)}
        description={`Where the money received in ${utilizationPeriod(u)} went`}
        actions={
          <>
            <MonthPicker currentMonth={month} basePath="/payment-utilization" />
            <PdfActions href={`/payment-utilization/pdf?month=${month}`} label="Download PDF" title={`Payment utilization · ${monthName}`} variant="success" />
          </>
        }
      />

      <p className="flex gap-2.5 text-sm text-zinc-600">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-zinc-400" />
        <span>
          Built from your entries: customer payments, vendor payments, expenses and withdrawals (cash, bank and cheques only). Each payment out
          is matched to the oldest money received on or before its date. To change a figure, open it and edit or delete the entry there.
        </span>
      </p>

      {noExpenses && (
        <p className={`${cardClass} p-4 text-sm text-amber-800 flex gap-2.5`}>
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>Expenses and withdrawals are left out until the profit migration is run in the Supabase SQL Editor.</span>
        </p>
      )}

      {empty ? (
        <p className={`${cardClass} p-6 text-sm text-zinc-600 text-center`}>No money was received from customers or paid out in {monthName}.</p>
      ) : (
        <UseTable u={u} monthName={monthName} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        <WhereItWent u={u} monthName={monthName} />
        <KeyFigures u={u} monthName={monthName} />
      </div>

      <Receivables u={u} />
    </div>
  );
}

const n = (v: number | undefined) => (!v || Math.abs(v) < 0.5 ? '-' : v < 0 ? `(${Math.round(-v).toLocaleString('en-PK')})` : Math.round(v).toLocaleString('en-PK'));
const dayMonth = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }).replace(' ', '-');
const th = 'px-3 py-2 text-xs font-semibold text-zinc-600 whitespace-nowrap';
const td = 'px-3 py-2 whitespace-nowrap tabular-nums';
const linkClass = 'hover:underline underline-offset-2';

function Section({ title, children, note }: { title: string; children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <section className={`${cardClass} overflow-hidden`}>
      <h2 className="px-4 py-3 border-b border-zinc-100 text-sm font-semibold text-zinc-900">{title}</h2>
      {children}
      {note && <div className="px-4 py-3 border-t border-zinc-100 text-xs text-zinc-500">{note}</div>}
    </section>
  );
}

function UseTable({ u, monthName }: { u: PaymentUtilization; monthName: string }) {
  return (
    <Section
      title="1. Customer payments and their utilization"
      note={
        u.rows.length > 0 || u.earlier.total > 0 ? (
          <>
            <span className="lg:hidden">Swipe the table sideways to see every column. </span>
            Tap a customer to see or change the payment; tap a column heading to see those payments.
          </>
        ) : undefined
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 border-b border-zinc-200">
            <tr>
              <th className={`${th} text-left`}>Date</th>
              <th className={`${th} text-left`}>Customer</th>
              <th className={`${th} text-right`}>Received</th>
              {u.columns.map((c) => (
                <th key={c.key} className={`${th} text-right`}>
                  <Link href={c.href} className={linkClass}>
                    {c.label}
                  </Link>
                </th>
              ))}
              <th className={`${th} text-right`}>Total used</th>
              <th className={`${th} text-right`}>Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 text-zinc-700">
            {u.rows.map((r) => (
              <tr key={r.id}>
                <td className={td}>{dayMonth(r.date)}</td>
                <td className="px-3 py-2 min-w-[9rem]">
                  <Link href={`/customers/${r.partyId}`} className={`${linkClass} font-medium text-zinc-900`}>
                    {r.party}
                  </Link>
                </td>
                <td className={`${td} text-right font-medium text-zinc-900`}>{n(r.received)}</td>
                {u.columns.map((c) => (
                  <td key={c.key} className={`${td} text-right`}>
                    {n(r.used[c.key])}
                  </td>
                ))}
                <td className={`${td} text-right`}>{n(r.totalUsed)}</td>
                <td className={`${td} text-right ${r.balance > 0.5 ? 'text-emerald-700 font-medium' : ''}`}>{n(r.balance) === '-' ? '0' : n(r.balance)}</td>
              </tr>
            ))}
            <tr className="bg-sky-50/70 font-semibold text-zinc-900">
              <td className={td} />
              <td className="px-3 py-2">TOTAL</td>
              <td className={`${td} text-right`}>{n(u.totals.received)}</td>
              {u.columns.map((c) => (
                <td key={c.key} className={`${td} text-right`}>
                  {n(u.totals.used[c.key])}
                </td>
              ))}
              <td className={`${td} text-right`}>{n(u.totals.totalUsed)}</td>
              <td className={`${td} text-right`}>{n(u.totals.balance) === '-' ? '0' : n(u.totals.balance)}</td>
            </tr>
            {u.earlier.total > 0 && (
              <tr className="bg-amber-50 text-amber-900">
                <td className={td} />
                <td className="px-3 py-2 min-w-[12rem]">Also paid from money before {monthName} (or investment)</td>
                <td className={`${td} text-right`}>-</td>
                {u.columns.map((c) => (
                  <td key={c.key} className={`${td} text-right`}>
                    {n(u.earlier.used[c.key])}
                  </td>
                ))}
                <td className={`${td} text-right font-semibold`}>{n(u.earlier.total)}</td>
                <td className={`${td} text-right`}>-</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function WhereItWent({ u, monthName }: { u: PaymentUtilization; monthName: string }) {
  return (
    <Section
      title="2. Where the money went"
      note={
        u.earlierLines.length > 0 ? (
          <>
            Also paid from money before {monthName}:{' '}
            {u.earlierLines.map((l, i) => (
              <span key={l.label}>
                {i > 0 && ', '}
                <Link href={l.href} className={linkClass}>
                  {l.label}
                </Link>{' '}
                Rs. {n(l.amount)}
              </span>
            ))}
            .
          </>
        ) : undefined
      }
    >
      <table className="w-full text-sm">
        <thead className="bg-zinc-50 border-b border-zinc-200">
          <tr>
            <th className={`${th} text-left`}>Paid for</th>
            <th className={`${th} text-right`}>Amount</th>
            <th className={`${th} text-right`}>% of received</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 text-zinc-700">
          {u.lines.map((l) => (
            <tr key={`${l.group}-${l.label}`}>
              <td className="px-3 py-2">
                <Link href={l.href} className={linkClass}>
                  {l.label}
                </Link>
              </td>
              <td className={`${td} text-right`}>{n(l.amount)}</td>
              <td className={`${td} text-right`}>{l.share}%</td>
            </tr>
          ))}
          <tr className="bg-sky-50/70 font-semibold text-zinc-900">
            <td className="px-3 py-2">Balance (not yet utilized)</td>
            <td className={`${td} text-right`}>{n(u.totals.balance) === '-' ? '0' : n(u.totals.balance)}</td>
            <td className={`${td} text-right`}>{u.totals.received ? Math.round((u.totals.balance / u.totals.received) * 1000) / 10 : 0}%</td>
          </tr>
        </tbody>
      </table>
    </Section>
  );
}

function KeyFigures({ u, monthName }: { u: PaymentUtilization; monthName: string }) {
  const rows: [string, number, boolean?][] = [
    ['Total received', u.key.received],
    ['Total utilized (vendors + salary + other expenses)', u.key.utilized],
    ['Withdrawal (personal)', u.key.withdrawn],
    ['Balance remaining', u.key.balance, true],
    ...(u.key.fromEarlier > 0 ? ([[`Paid from money before ${monthName}`, u.key.fromEarlier]] as [string, number][]) : []),
    ['Receivable from customers', u.key.receivable],
  ];
  return (
    <Section
      title="3. Key figures"
      note={u.hasPayable ? 'Receivable from customers is after give and take with customers you also buy from (table 4), as on the dashboard.' : undefined}
    >
      <ul className="divide-y divide-zinc-100 text-sm">
        {rows.map(([label, value, total]) => (
          <li key={label} className={`px-4 py-2.5 flex justify-between gap-3 ${total ? 'bg-sky-50/70 font-semibold text-zinc-900' : 'text-zinc-700'}`}>
            <span>{label}</span>
            <span className="tabular-nums whitespace-nowrap">Rs. {n(value) === '-' ? '0' : n(value)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Receivables({ u }: { u: PaymentUtilization }) {
  const credits = u.receivableTotals.credits !== 0;
  const both = u.hasPayable;
  const t = u.receivableTotals;
  return (
    <Section
      title="4. Customer receivables"
      note={
        <>
          Outstanding = before the month + billed - received - returns and settlements. Below 0 (in brackets): an advance.
          {both && ' For a customer you also buy from (raw material, say): Net = outstanding - what you owe them for purchases. Below 0 (in brackets): you owe them.'}
        </>
      }
    >
      {u.receivables.length === 0 ? (
        <p className="px-4 py-6 text-sm text-zinc-600 text-center">No customer owes anything.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 border-b border-zinc-200">
              <tr>
                <th className={`${th} text-left`}>Customer</th>
                <th className={`${th} text-right`}>Before the month</th>
                <th className={`${th} text-right`}>Billed</th>
                <th className={`${th} text-right`}>Received</th>
                {credits && <th className={`${th} text-right`}>Returns, settled</th>}
                <th className={`${th} text-right`}>Outstanding</th>
                {both && <th className={`${th} text-right`}>Payable to them (purchases)</th>}
                {both && <th className={`${th} text-right`}>Net (after give and take)</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-zinc-700">
              {u.receivables.map((r) => (
                <tr key={r.customerId}>
                  <td className="px-3 py-2 min-w-[9rem]">
                    <Link href={`/customers/${r.customerId}`} className={`${linkClass} font-medium text-zinc-900`}>
                      {r.name}
                    </Link>
                  </td>
                  <td className={`${td} text-right`}>{n(r.previous)}</td>
                  <td className={`${td} text-right`}>{n(r.billed)}</td>
                  <td className={`${td} text-right`}>{n(r.received)}</td>
                  {credits && <td className={`${td} text-right`}>{n(r.credits)}</td>}
                  <td className={`${td} text-right font-medium text-zinc-900`}>{n(r.outstanding) === '-' ? '0' : n(r.outstanding)}</td>
                  {both && (
                    <td className={`${td} text-right`}>
                      {Math.abs(r.payable) >= 0.5 ? (
                        <Link href={`/vendors/${r.customerId}`} className={linkClass}>
                          {n(r.payable)}
                        </Link>
                      ) : (
                        '-'
                      )}
                    </td>
                  )}
                  {both && (
                    <td className={`${td} text-right font-semibold ${r.net < -0.5 ? 'text-rose-700' : 'text-zinc-900'}`}>{n(r.net) === '-' ? '0' : n(r.net)}</td>
                  )}
                </tr>
              ))}
              <tr className="bg-sky-50/70 font-semibold text-zinc-900">
                <td className="px-3 py-2">TOTAL</td>
                <td className={`${td} text-right`}>{n(t.previous)}</td>
                <td className={`${td} text-right`}>{n(t.billed)}</td>
                <td className={`${td} text-right`}>{n(t.received)}</td>
                {credits && <td className={`${td} text-right`}>{n(t.credits)}</td>}
                <td className={`${td} text-right`}>{n(t.outstanding)}</td>
                {both && <td className={`${td} text-right`}>{n(t.payable)}</td>}
                {both && <td className={`${td} text-right`}>{n(t.net)}</td>}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}
